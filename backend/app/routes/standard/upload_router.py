
import os
import sys
import pandas as pd
import traceback
import logging
import json
import io
from typing import List, Dict, Any, Tuple, Union
from datetime import datetime

from fastapi import APIRouter, File as FastFile, UploadFile, HTTPException, Depends
from fastapi.encoders import jsonable_encoder
from openai import OpenAI
import numpy as np
from sqlalchemy.orm import Session

# Import database models and utilities
from app.utils.db import get_db
from app.routes.profile.profileModels import User
from app.routes.profile.profileHelperFunctions import get_current_user
from app.routes.standard.fileModel import File  # Assuming File model exists
from app.routes.standard.fileSchema import FileCreate, FileResponse

# Define a delimiter that is unlikely to appear in sheet names or column names.
PREFIX_DELIMITER = "__"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
router = APIRouter()

# Initialize OpenAI client
try:
    openai_client = OpenAI(
        api_key=os.getenv('OPENAI_API_KEY', '')
    )
except Exception as e:
    logger.error(f"OpenAI Client Initialization Error: {e}")
    openai_client = None

def detect_header_and_data_rows(file_path: str, sheet_name: str) -> Tuple[int, int]:
    try:
        sample_df = pd.read_excel(file_path, sheet_name=sheet_name, header=None, nrows=20)
        non_empty_row_indices = []
        for row_idx in range(len(sample_df)):
            row = sample_df.iloc[row_idx]
            non_empty_cells = sum(1 for cell in row if pd.notna(cell) and str(cell).strip() != '')
            if non_empty_cells > 0:
                non_empty_row_indices.append((row_idx, non_empty_cells))
        if not non_empty_row_indices:
            logger.warning(f"Sheet '{sheet_name}' appears to be empty")
            return 0, 1
        first_non_empty_row, cell_count = non_empty_row_indices[0]
        best_header_row = first_non_empty_row
        best_score = 0
        for i, (row_idx, cell_count) in enumerate(non_empty_row_indices):
            if i + 1 >= len(non_empty_row_indices):
                continue
            row_data = sample_df.iloc[row_idx]
            string_count = sum(1 for cell in row_data if isinstance(cell, str) and str(cell).strip() != '')
            score = string_count / cell_count if cell_count > 0 else 0
            if i + 1 < len(non_empty_row_indices):
                next_row_idx = non_empty_row_indices[i + 1][0]
                if next_row_idx == row_idx + 1:
                    score += 0.5
            if score > best_score:
                best_score = score
                best_header_row = row_idx
        data_start_row = best_header_row + 1
        if data_start_row >= len(sample_df) or not any(non_empty_row_indices):
            data_start_row = best_header_row
        logger.info(f"Sheet '{sheet_name}': Detected header at row {best_header_row+1}, data starts at row {data_start_row+1}")
        return best_header_row, data_start_row
    except Exception as e:
        logger.warning(f"Error detecting header/data rows in '{sheet_name}': {e}")
        return 0, 1

def ai_analyze_data_structure(dataframes: List[pd.DataFrame], sheet_names: List[str]) -> Dict[str, Any]:
    if not openai_client:
        return {"error": "OpenAI client not initialized"}
    sheets_summary = []
    for sheet, df in zip(sheet_names, dataframes):
        sample_data = []
        if not df.empty:
            sample_rows = min(5, len(df))
            for _, row in df.head(sample_rows).iterrows():
                sample_data.append({col: str(val) for col, val in row.items()})
        sheet_info = {
            "name": sheet,
            "columns": list(df.columns),
            "row_count": len(df),
            "data_types": {col: str(df[col].dtype) for col in df.columns},
            "sample_data": sample_data,
            "null_counts": {col: int(df[col].isna().sum()) for col in df.columns}
        }
        sheets_summary.append(sheet_info)
    try:
        response = openai_client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {
                    "role": "system", 
                    "content": """You are an expert data analyst specializing in Excel sheet merging and data cleaning.
Analyze the following sheet structures and provide insights on:
1. Data quality issues and anomalies that need cleaning before merging
2. Specific data cleaning recommendations for each sheet
3. Potential common merge columns with exact names
4. Recommended merge strategy
5. Estimated merge complexity

Respond in a detailed, structured JSON format with the following keys:
- data_quality_issues: List of specific issues found
- data_cleaning_recommendations: List of cleaning steps with type, column, and method
- recommended_merge_column: Exact name of column to use for merging
- merge_strategy: One of "inner", "outer", "left", "right"
- complexity: "low", "medium", or "high"
"""
                },
                {
                    "role": "user", 
                    "content": json.dumps(sheets_summary, indent=2)
                }
            ],
            response_format={"type": "json_object"}
        )
        ai_analysis = json.loads(response.choices[0].message.content)
        return ai_analysis
    except Exception as e:
        logger.error(f"AI Analysis Error: {e}")
        return {"error": str(e)}

def ai_data_quality_cleanup(dataframes: List[pd.DataFrame], sheet_names: List[str], ai_analysis: Dict[str, Any]) -> List[pd.DataFrame]:
    cleaned_dataframes = []
    cleaning_steps = ai_analysis.get('data_cleaning_recommendations', [])
    for i, (df, sheet_name) in enumerate(zip(dataframes, sheet_names)):
        cleaned_df = df.copy()
        logger.info(f"Cleaning sheet: {sheet_name}")
        cleaned_df = cleaned_df.replace('', pd.NA)
        for step in cleaning_steps:
            step_type = step.get('type', '')
            target_sheet = step.get('sheet', None)
            if target_sheet and target_sheet != sheet_name:
                continue
            if step_type == 'remove_duplicates':
                columns = step.get('columns', None)
                if columns:
                    valid_columns = [col for col in columns if col in cleaned_df.columns]
                    if valid_columns:
                        cleaned_df = cleaned_df.drop_duplicates(subset=valid_columns)
                else:
                    cleaned_df = cleaned_df.drop_duplicates()
                logger.info(f"  - Removed duplicates")
            elif step_type == 'fill_na':
                column = step.get('column')
                method = step.get('method', 'mean')
                if column and column in cleaned_df.columns:
                    col_dtype = cleaned_df[column].dtype
                    if pd.api.types.is_numeric_dtype(col_dtype):
                        if method == 'mean':
                            cleaned_df[column] = cleaned_df[column].fillna(cleaned_df[column].mean())
                        elif method == 'median':
                            cleaned_df[column] = cleaned_df[column].fillna(cleaned_df[column].median())
                        elif method == 'mode':
                            if not cleaned_df[column].mode().empty:
                                cleaned_df[column] = cleaned_df[column].fillna(cleaned_df[column].mode()[0])
                        elif method == 'zero':
                            cleaned_df[column] = cleaned_df[column].fillna(0)
                    elif method == 'mode' and not cleaned_df[column].mode().empty:
                        cleaned_df[column] = cleaned_df[column].fillna(cleaned_df[column].mode()[0])
                    elif method == 'empty_string':
                        cleaned_df[column] = cleaned_df[column].fillna('')
                    elif method == 'custom' and 'value' in step:
                        cleaned_df[column] = cleaned_df[column].fillna(step['value'])
                    logger.info(f"  - Filled NA in column '{column}' using method '{method}'")
            elif step_type == 'fix_date_format':
                column = step.get('column')
                if column and column in cleaned_df.columns:
                    try:
                        cleaned_df[column] = pd.to_datetime(cleaned_df[column], errors='coerce')
                        logger.info(f"  - Fixed date format in column '{column}'")
                    except Exception as e:
                        logger.warning(f"  - Failed to fix date format in column '{column}': {e}")
            elif step_type == 'strip_whitespace':
                column = step.get('column')
                if column and column in cleaned_df.columns and cleaned_df[column].dtype == 'object':
                    cleaned_df[column] = cleaned_df[column].astype(str).str.strip()
                    logger.info(f"  - Stripped whitespace in column '{column}'")
        cleaned_dataframes.append(cleaned_df)
        logger.info(f"Cleaning completed for sheet: {sheet_name}")
    return cleaned_dataframes

def prefix_columns_with_sheet_name(dataframes: List[pd.DataFrame], sheet_names: List[str], merge_column: Union[str, None]) -> List[pd.DataFrame]:
    renamed_dataframes = []
    merge_column_norm = merge_column.strip().lower() if merge_column and isinstance(merge_column, str) else None
    for sheet, df in zip(sheet_names, dataframes):
        new_columns = {}
        for col in df.columns:
            col_norm = col.strip().lower() if isinstance(col, str) else None
            if merge_column_norm and col_norm == merge_column_norm:
                new_columns[col] = col
            else:
                new_columns[col] = f"{sheet}{PREFIX_DELIMITER}{col}"
        renamed_df = df.rename(columns=new_columns)
        renamed_dataframes.append(renamed_df)
        logger.info(f"Sheet '{sheet}' column renaming:")
        for old_col, new_col in new_columns.items():
            logger.info(f"  - '{old_col}' -> '{new_col}'")
    return renamed_dataframes

def ai_intelligent_merge(dataframes: List[pd.DataFrame], sheet_names: List[str], ai_analysis: Dict[str, Any]) -> pd.DataFrame:
    if not ai_analysis or 'recommended_merge_column' not in ai_analysis:
        logger.info("No AI merge recommendation available. Using default merge strategy.")
        if len(dataframes) < 2:
            logger.info("Only one sheet available. No merging needed.")
            return dataframes[0]
        common_columns = set(dataframes[0].columns).intersection(*[set(df.columns) for df in dataframes[1:]])
        if not common_columns:
            logger.info("No common columns found. Using simple concatenation.")
            return pd.concat(dataframes, axis=1)
        merge_column = list(common_columns)[0]
        logger.info(f"Using common column for merging: {merge_column}")
        merged_df = dataframes[0]
        for i, df in enumerate(dataframes[1:], 1):
            merged_df = pd.merge(merged_df, df, on=merge_column, how='outer')
            logger.info(f"Merged sheet {i} using column '{merge_column}'")
    else:
        merge_column = ai_analysis.get('recommended_merge_column')
        merge_strategy = ai_analysis.get('merge_strategy', 'outer')
        logger.info(f"Using AI-recommended merge strategy: column='{merge_column}', method='{merge_strategy}'")
        missing_merge_column = []
        for i, (df, sheet) in enumerate(zip(dataframes, sheet_names)):
            if merge_column not in df.columns:
                missing_merge_column.append(sheet)
        if missing_merge_column:
            logger.warning(f"Merge column '{merge_column}' missing in sheets: {missing_merge_column}")
            common_columns = set(dataframes[0].columns).intersection(*[set(df.columns) for df in dataframes[1:]])
            if common_columns:
                merge_column = list(common_columns)[0]
                logger.info(f"Using fallback common column for merging: {merge_column}")
            else:
                logger.warning("No common columns found. Using simple concatenation.")
                return pd.concat(dataframes, axis=1)
        merged_df = dataframes[0]
        for i, df in enumerate(dataframes[1:], 1):
            merged_df = pd.merge(merged_df, df, on=merge_column, how=merge_strategy)
            logger.info(f"Merged sheet {i} using column '{merge_column}' with '{merge_strategy}' method")
    
    # Sort the merged dataframe based on the merge column's data type
    if merge_column in merged_df.columns:
        try:
            # Try to determine data type of the merge column
            column_data = merged_df[merge_column]
            logger.info(f"Sorting merged dataframe by column '{merge_column}'")
            
            # Handle different data types
            if pd.api.types.is_numeric_dtype(column_data):
                logger.info(f"Detected numeric data type for sort column '{merge_column}'")
                merged_df = merged_df.sort_values(by=merge_column, ascending=True, na_position='last')
            elif pd.api.types.is_datetime64_any_dtype(column_data):
                logger.info(f"Detected datetime data type for sort column '{merge_column}'")
                merged_df = merged_df.sort_values(by=merge_column, ascending=True, na_position='last')
            else:
                # Try to convert to datetime
                try:
                    merged_df[merge_column] = pd.to_datetime(merged_df[merge_column], errors='coerce')
                    logger.info(f"Converted '{merge_column}' to datetime for sorting")
                    merged_df = merged_df.sort_values(by=merge_column, ascending=True, na_position='last')
                except:
                    # Fall back to string sorting
                    logger.info(f"Using string-based sorting for column '{merge_column}'")
                    merged_df = merged_df.sort_values(by=merge_column, ascending=True, na_position='last')
            
            logger.info(f"Successfully sorted merged dataframe based on '{merge_column}'")
        except Exception as sort_error:
            logger.warning(f"Error sorting by merge column '{merge_column}': {sort_error}")
            logger.warning(f"Returning unsorted merged dataframe")
    else:
        logger.warning(f"Merge column '{merge_column}' not found in merged dataframe. Skipping sort.")
    
    return merged_df

def ai_standardize_column_names(merged_df: pd.DataFrame) -> pd.DataFrame:
    standard_template = [
        "Employee ID",
        "Employee Name",
        "Date of Birth",
        "Social Security Number",
        "Bank Account Number",
        "Department",
        "Designation",
        "Grade",
        "Date of Employment",
        "Date of Departure",
        "Employment Status",
        "Payment Reference Number",
        "Payment Reference Date",
        "Actual Net Pay",
        "Master Total Deduction",
        "Actual Total Deduction",
        "Actual Total Allowance",
        "Leave Without Pay",
        "Leave Availed",
        "Federal Withholding Tax Deduction",
        "Medicare Tax Deduction",
        "Social Security Tax Deduction",
        "Performance Incentive",
        "Retirement Benefit Pay Amount",
        "Staff Loan Recovery",
        "Bi-Week/Month",
        "Payment Approver",
        "Staff Loan Recovery Bi-Week/Month"
    ]
    candidate_names = []
    col_info = {}
    for col in merged_df.columns:
        if PREFIX_DELIMITER in col:
            prefix, candidate = col.split(PREFIX_DELIMITER, 1)
            candidate = candidate.strip()
            candidate_names.append(candidate)
            col_info[candidate] = (prefix, col)
        else:
            candidate = col.strip()
            candidate_names.append(candidate)
            col_info[candidate] = ("", col)
    logger.info(f"Standardizing {len(candidate_names)} column names")
    prompt = f"""You are an expert data analyst. Given a list of original column candidate names and a standard template naming, 
please map each candidate name to the closest matching standard template column name if possible. 
If there is no close match, keep the original candidate name.
The standard template naming is:
{standard_template}
The original candidate names are:
{candidate_names}
Respond with a valid JSON object where each key is the original candidate name and the value is the mapped standard column name.
"""
    mapping = {}
    if openai_client:
        try:
            response = openai_client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"}
            )
            mapping = json.loads(response.choices[0].message.content)
            logger.info(f"AI standardization mapping generated successfully")
        except Exception as e:
            logger.error(f"AI standardization mapping error: {e}")
            mapping = {}
    new_columns = {}
    for candidate, standardized in mapping.items():
        prefix, original_col = col_info[candidate]
        if prefix:
            new_columns[original_col] = f"{prefix}{PREFIX_DELIMITER}{standardized}"
        else:
            new_columns[original_col] = standardized
    for old_col, new_col in new_columns.items():
        logger.info(f"Column standardization: '{old_col}' -> '{new_col}'")
    merged_df = merged_df.rename(columns=new_columns)
    return merged_df

# Recursive sanitizer for JSON-serializable output
def recursive_sanitize(obj):
    if isinstance(obj, dict):
        return {key: recursive_sanitize(value) for key, value in obj.items()}
    elif isinstance(obj, list):
        return [recursive_sanitize(item) for item in obj]
    elif isinstance(obj, (float, np.floating)):
        try:
            value = float(obj)
        except Exception:
            return None
        if np.isnan(value) or np.isinf(value) or abs(value) > 1e308:
            return None
        else:
            return value
    else:
        return obj

# New function to save the merged file to the database
def save_merged_file_to_db(db: Session, merged_df: pd.DataFrame, file_name: str, user_id: int) -> File:
    """
    Save the merged DataFrame to the database as a new File entity
    
    Args:
        db: Database session
        merged_df: The merged pandas DataFrame
        file_name: Original file name
        user_id: ID of the user who uploaded the file
        
    Returns:
        The created File entity
    """
    try:
        # Convert DataFrame to CSV string
        csv_buffer = io.StringIO()
        merged_df.to_csv(csv_buffer, index=False)
        csv_content = csv_buffer.getvalue()
        
        # Create a new file record
        file_create = FileCreate(
            file_name=f"merged_{file_name}",
            created_by=user_id,
            csv_content=csv_content
        )
        
        # Create the database entity
        db_file = File(
            file_name=file_create.file_name,
            csv_content=file_create.csv_content,
            created_at=datetime.now(),
            created_by=file_create.created_by
        )
        
        # Add to database and commit
        db.add(db_file)
        db.commit()
        db.refresh(db_file)
        
        logger.info(f"File saved to database with ID: {db_file.id}")
        return db_file
    except Exception as e:
        db.rollback()
        logger.error(f"Database error while saving merged file: {e}")
        raise

@router.post("/intelligent-excel-merger")
async def intelligent_excel_sheet_merger(
    file: UploadFile = FastFile(...), 
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(User.email == current_user["sub"]).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid user authentication")
    
    file_location = None
    try:
        os.makedirs("uploads", exist_ok=True)
        file_location = os.path.join("uploads", f"temp_{os.getpid()}_{file.filename}")
        with open(file_location, "wb+") as file_object:
            file_object.write(await file.read())
        
        xls = pd.ExcelFile(file_location)
        logger.info(f"Sheets found: {xls.sheet_names}")
        dataframes = []
        sheet_names = []
        for sheet in xls.sheet_names:
            try:
                header_row, data_start_row = detect_header_and_data_rows(file_location, sheet)
                df = pd.read_excel(file_location, sheet_name=sheet, header=header_row)
                if not df.empty:
                    dataframes.append(df)
                    sheet_names.append(sheet)
                    logger.info(f"Sheet '{sheet}' -> Header row: {header_row+1}, Data starts: {data_start_row+1}, Rows: {len(df)}, Columns: {list(df.columns)}")
                else:
                    logger.warning(f"Sheet '{sheet}' is empty after reading, skipping")
            except Exception as sheet_read_error:
                logger.warning(f"Error reading sheet '{sheet}': {sheet_read_error}")
        
        if not dataframes:
            raise HTTPException(status_code=400, detail="No readable sheets found in the Excel file")
        
        logger.info("Analyzing data structure with AI...")
        ai_analysis = ai_analyze_data_structure(dataframes, sheet_names)
        
        logger.info("Performing AI-recommended data cleanup...")
        cleaned_dataframes = ai_data_quality_cleanup(dataframes, sheet_names, ai_analysis)
        
        if ai_analysis and 'recommended_merge_column' in ai_analysis:
            merge_column = ai_analysis['recommended_merge_column']
            logger.info(f"Using AI-recommended merge column: {merge_column}")
        else:
            if len(cleaned_dataframes) > 1:
                common_columns = set(cleaned_dataframes[0].columns).intersection(*(set(df.columns) for df in cleaned_dataframes[1:]))
                merge_column = list(common_columns)[0] if common_columns else None
                logger.info(f"Using fallback merge column: {merge_column}")
            else:
                merge_column = None
                logger.info("No merge column needed (single sheet)")
        
        logger.info("Prefixing columns with full sheet names...")
        prefixed_dataframes = prefix_columns_with_sheet_name(cleaned_dataframes, sheet_names, merge_column)
        
        logger.info("Performing intelligent merge and sort...")
        merged_df = ai_intelligent_merge(prefixed_dataframes, sheet_names, ai_analysis)
        
        logger.info("Standardizing column names...")
        merged_df = ai_standardize_column_names(merged_df)
        
        # Sanitize merged_df using applymap
        def sanitize_value(x):
            if isinstance(x, (float, np.floating)):
                try:
                    value = float(x)
                except Exception:
                    return None
                if np.isnan(value) or np.isinf(value) or abs(value) > 1e308:
                    return None
                else:
                    return value
            return x
        merged_df = merged_df.applymap(sanitize_value)
        
        # Save the file to the local filesystem (for backward compatibility)
        merged_output_path = os.path.join("uploads", f"merged_{os.getpid()}_{file.filename}")
        merged_df.to_excel(merged_output_path, index=False)
        logger.info(f"Merged file saved to: {merged_output_path}")
        
        # Save the file to the database
        logger.info(f"Saving merged file to database for user ID: {user.id}")
        db_file = save_merged_file_to_db(db, merged_df, file.filename, user.id)
        
        response_content = {
            "status": "success",
            "filename": file.filename,
            "sheets_analyzed": len(sheet_names),
            "merged_file_path": merged_output_path,
            "merged_columns": list(merged_df.columns),
            "merged_rows": len(merged_df),
            "sorted_by_column": merge_column if merge_column in merged_df.columns else None,
            "database_file_id": db_file.id,  # Add the database file ID to the response
            "merged_data": merged_df.to_dict(orient="records"),
            "ai_analysis": ai_analysis
        }
        
        # Recursively sanitize the entire response content
        response_content = recursive_sanitize(response_content)
        
        return jsonable_encoder(response_content)
        
    except HTTPException as http_err:
        logger.error(f"HTTP Error: {http_err.detail}")
        raise
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=500, 
            detail=f"Internal Server Error: {str(e)}"
        )
    finally:
        if file_location and os.path.exists(file_location):
            try:
                os.remove(file_location)
                logger.info(f"Temporary file {file_location} removed")
            except Exception as cleanup_error:
                logger.error(f"Error removing temporary file: {cleanup_error}")


@router.get("/user/me", response_model=List[FileResponse])
def get_files_by_user( current_user: User = Depends(get_current_user),db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == current_user["sub"]).first()

    if not user:
        raise HTTPException(status_code=401, detail="Invalid user authentication")

    files = db.query(File).filter(File.created_by == user.id).all()
    return files



