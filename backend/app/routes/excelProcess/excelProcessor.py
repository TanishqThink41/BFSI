from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from typing import List, Dict
from sqlalchemy.orm import Session
import pandas as pd
import io
import openai
import json
import os
from app.utils.db import get_db
from app.routes.profile.profileModels import User
from app.routes.profile.profileHelperFunctions import get_current_user
from dotenv import load_dotenv
from app.routes.standard.formatMappingModel import FormatMapping

load_dotenv()


# Load API key from environment variable
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
openai.api_key = OPENAI_API_KEY

router = APIRouter()
client = openai.OpenAI()

# Helper function to detect header row in a dataframe
def detect_header_row(df_peek, min_threshold=0.3, max_rows_to_check=15):
    """
    Detects the most likely header row in the first few rows of a dataframe.
    Returns the index of the detected header row.
    """
    rows_to_check = min(len(df_peek), max_rows_to_check)
    
    for i in range(rows_to_check):
        # Check if row has actual content (not entirely NaN or empty strings)
        row_values = df_peek.iloc[i].astype(str)
        non_empty = row_values[row_values.str.strip() != ''].count()
        
        # If row has significant content, consider it as potential header row
        if non_empty > 0 and non_empty > (len(df_peek.columns) * min_threshold):
            return i
    
    # Default to first row if no suitable header row found
    return 0

# -----------------------------
# 1. Header extraction endpoint - keeping all column names
# -----------------------------
@router.post("/get-headers")
async def get_unique_excel_headers(file: UploadFile = File(...)):
    try:
        contents = await file.read()
        excel_data = pd.ExcelFile(io.BytesIO(contents), engine="openpyxl")

        month_names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 
                      'August', 'September', 'October', 'November', 'December']

        all_headers = []
        sheet_info = []  # For debugging/informational purposes
        
        for sheet_name in excel_data.sheet_names:
            # Read first several rows without headers to inspect content
            df_peek = pd.read_excel(excel_data, sheet_name=sheet_name, header=None, nrows=15)
            
            # Find the header row for this specific sheet
            header_row = detect_header_row(df_peek)
            
            # Now read the dataframe with the proper header row
            df = pd.read_excel(excel_data, sheet_name=sheet_name, header=header_row)
            
            # Store sheet info for logging
            sheet_headers = [str(col).strip() for col in df.columns if str(col).strip() and str(col).strip() != 'nan']
            
            sheet_info.append({
                "sheet_name": sheet_name,
                "header_row_index": header_row,
                "columns_found": len(sheet_headers),
                "headers": sheet_headers
            })
            
            # Add these headers to our collection
            all_headers.extend(df.columns)
            
            print(f"Sheet: {sheet_name}, Header row: {header_row}, Headers found: {len(df.columns)}")

        # Keep track of all headers
        all_processed_headers = []
        # Keep track of headers after month prefix removal - for deduplication only
        common_headers_tracker = {}
        skipped_headers = 0
        
        for header in all_headers:
            header_str = str(header).strip()
            
            # Skip empty headers and unnamed columns
            if (not header_str or 
                header_str == 'nan' or 
                header_str.lower() == 'unnamed' or 
                header_str.lower().startswith('unnamed:')):
                skipped_headers += 1
                continue
                
            # Process month prefixes only for tracking duplicates after removal
            # but keep the original header in all_processed_headers
            month_prefix_found = False
            for month in month_names:
                if header_str.startswith(month):
                    common_header = header_str[len(month):].lstrip()
                    if common_header:  # Only add if there's something after the month
                        common_headers_tracker[common_header] = True
                        month_prefix_found = True
                    break
            
            # Always add the original header (with any month prefix) to the list
            all_processed_headers.append(header_str)

        # Deduplicate while preserving order
        seen = set()
        deduplicated_headers = []
        for h in all_processed_headers:
            if h not in seen:
                seen.add(h)
                deduplicated_headers.append(h)
        
        print(f"Found {len(deduplicated_headers)} headers across {len(excel_data.sheet_names)} sheets")
        print(f"Skipped {skipped_headers} empty or unnamed headers")
        
        return {
            "status": "success",
            "headers": deduplicated_headers,
            "sheet_info": sheet_info,
            "total_sheets": len(excel_data.sheet_names),
            "total_headers": len(deduplicated_headers)
        }
    except Exception as e:
        print(f"Error processing Excel file: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Error processing Excel file: {str(e)}"
        )


# ----------------------------
# 2. Function for LLM-based Description + Required Columns
# ----------------------------
def get_description_and_required_columns_from_llm(header: str) -> Dict[str, any]:
    prompt = f"""
You are an assistant helping define Excel headers in payroll, HR, or business reporting contexts.

For the given header: "{header}"

Please respond in this exact JSON format:

{{
  "description": "<a concise and professional one-line description of the header without repeating the header name>",
  "columns_required": ["<column1>", "<column2>", "..."]
}}

Notes:
- The description should not include the header name directly.
- The "columns_required" should include all other fields needed to compute or derive this header (e.g., for 'Average Salary', you may need 'Total Salary Expense' and 'Average Number of Employees').
"""

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.0
        )

        content = response.choices[0].message.content.strip()

        # Try to parse LLM's JSON response
        data = json.loads(content)
        print(f"AI Response for '{header}': {data}")
        return {
            "description": data.get("description", "Description not available."),
            "columns_required": data.get("columns_required", [])
        }

    except Exception as e:
        print(f"Error calling OpenAI or parsing response: {str(e)}")
        return {
            "description": "Description not available.",
            "columns_required": []
        }


# -------------------------------------------------
# 3. Header mapping with AI-based descriptions - keeping all column names
# -------------------------------------------------
@router.post("/map-headers-with-ai")
async def get_headers_with_ai_descriptions(file: UploadFile = File(...),current_user: User = Depends(get_current_user),db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == current_user["sub"]).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid user authentication")
    try:
        contents = await file.read()
        excel_data = pd.ExcelFile(io.BytesIO(contents), engine="openpyxl")

        all_headers = []
        for sheet_name in excel_data.sheet_names:
            # Read first several rows without headers to inspect content
            df_peek = pd.read_excel(excel_data, sheet_name=sheet_name, header=None, nrows=15)
            
            # Find the header row for this specific sheet
            header_row = detect_header_row(df_peek)
            
            # Now read the dataframe with the proper header row
            df = pd.read_excel(excel_data, sheet_name=sheet_name, header=header_row)
            
            # Add these headers to our collection
            all_headers.extend(df.columns)

        processed_headers = list(set(str(header).strip() for header in all_headers))

        headers_with_details = []
        for header in processed_headers:
            result = get_description_and_required_columns_from_llm(header)
            headers_with_details.append({
                "original_header": header,
                "description": result["description"],
                "columns_required": result["columns_required"]
            })
        
        format_mapping = FormatMapping(
            header_mapping=headers_with_details,
            created_by=user.id
        )
        db.add(format_mapping)
        db.commit()
        db.refresh(format_mapping)

        return {
            "status": "success",
            "header_mapping_id": format_mapping.id,
            "header_mapping": format_mapping.header_mapping,

        }

    except Exception as e:
        print(f"Error processing Excel file: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))