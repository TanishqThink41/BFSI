from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
import pandas as pd
import io
import openai
import magic
from app.routes.workflow.workflowModels import Workflow
from app.routes.workflow.workflowSchemas import WorkflowResponse, UpdatePandasScriptsRequest
from app.utils.db import get_db
from dotenv import load_dotenv
import shutil
import os
from app.routes.profile.profileHelperFunctions import get_current_user
from app.routes.profile.profileModels import User
load_dotenv()
import json
import logging
from collections import Counter

logger = logging.getLogger(__name__)
# Load API key from environment variable
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

# Initialize OpenAI Client
client = openai.OpenAI(api_key=OPENAI_API_KEY)
router = APIRouter()


def infer_column_types(headers, preview_rows):
    """
    Infers data types of columns based on preview rows.

    Args:
        headers (list): List of column names.
        preview_rows (list of dict): List of dicts, each dict is a row of data.

    Returns:
        dict: Mapping of column name to inferred data type (str).
    """
    # Create a temporary DataFrame from the preview rows
    df_preview = pd.DataFrame(preview_rows)

    # Infer types
    inferred_types = {}
    for col in headers:
        dtype = df_preview[col].dtype

        if pd.api.types.is_integer_dtype(dtype):
            inferred_types[col] = "int"
        elif pd.api.types.is_float_dtype(dtype):
            inferred_types[col] = "float"
        elif pd.api.types.is_bool_dtype(dtype):
            inferred_types[col] = "bool"
        elif pd.api.types.is_datetime64_any_dtype(dtype):
            inferred_types[col] = "datetime"
        else:
            inferred_types[col] = "str"

    return inferred_types


def generate_pandas_code_and_explanation(headers, preview_rows, prompt, column_types):
    """Generates Pandas code and explanation using GPT-4o mini."""
    client = openai.OpenAI()  # Initialize OpenAI client

    system_prompt = (
        """You are a specialized Python assistant that generates Pandas code and clear explanations.

IMPORTANT RULES:
1. Generate valid Pandas code that solves the user's data manipulation task.
2. The dataset is already loaded in a DataFrame named `df`. Never redefine `df` or load data.
3. Always return the output DataFrame as `result_df`. No print statements, no displays.
4. Provide a CONCISE explanation with ONE formula/equation (if applicable) and a brief description that mentions:
   - The key transformation performed
   - Which columns are used/affected
   - The overall purpose of the code
5. Format your response as follows:
```python
# Your pandas code here
```
EXPLANATION: [Formula if applicable] Brief explanation mentioning key columns and transformation.

6. Use proper Pandas syntax and methods appropriate for the column data types provided.
7. Handle potential errors like missing values, incorrect types, or empty results.
8. Use efficient operations (vectorized when possible, avoid loops).
"""
    )

    user_message = f"The dataset has columns: {headers}. First few rows:\n{preview_rows}\n\n prompt: {prompt}\n\nColumn types:\n{column_types}"

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_message}],
        temperature=0.0
    )

    full_response = response.choices[0].message.content.strip()
    
    # Extract code and explanation
    code_section = full_response.split("```python")[1].split("```")[0].strip() if "```python" in full_response else ""
    explanation = full_response.split("EXPLANATION:")[1].strip() if "EXPLANATION:" in full_response else ""
    
    if not code_section:
        # Handle case where formatting wasn't followed
        if "```" in full_response:
            code_section = full_response.split("```")[1].strip()
        else:
            # Just take the first part before any explanation
            parts = full_response.split("\n\n")
            code_section = parts[0]
            explanation = "\n\n".join(parts[1:]) if len(parts) > 1 else ""
    
    return code_section, explanation

import pandas as pd

def calculate_code_similarity(generated_codes):
    """
    Calculates a similarity score between generated code snippets by executing them locally on a test pandas DataFrame.
    
    Each code snippet is expected to use the provided DataFrame (available as the variable 'df')
    and assign its result to a variable named 'result' in order to be compared.
    
    Args:
        generated_codes (list): List of code snippets as strings.
        
    Returns:
        dict: Dictionary containing similarity metrics with keys:
            - consensus_rate: Percentage of snippets that match the most common output.
            - unique_implementations: Count of distinct outputs.
            - total_snippets: Total number of snippets processed.
            - most_common_count: The count of snippets with the most common output.
    """
    # Handle empty list case
    if not generated_codes:
        return {
            "consensus_rate": 0,
            "unique_implementations": 0,
            "total_snippets": 0,
            "most_common_count": 0
        }
    
    # Define a common test DataFrame to be used in each snippet
    test_df = pd.DataFrame({
        'col1': [1, 2, 3],
        'col2': [4, 5, 6]
    })
    
    # List to collect outputs from each snippet
    outputs = []
    
    # Iterate over each code snippet, execute it in a fresh namespace and capture its output
    for code in generated_codes:
        namespace = {}
        # Provide pandas and the test DataFrame (accessible as 'df')
        namespace["pd"] = pd
        namespace["df"] = test_df
        try:
            # Execute the code snippet
            exec(code, namespace)
            # Each snippet should assign its execution result to the variable "result"
            output = namespace.get("result", None)
        except Exception as e:
            output = f"Error: {e}"
        outputs.append(output)
        print(f"Snippet output: {output}")

    # Group outputs based on their equality (using outputs_equal for comparison)
    groups = []
    for output in outputs:
        matched = False
        for group in groups:
            rep = group["rep"]
            if outputs_equal(output, rep):
                group["count"] += 1
                matched = True
                break
        if not matched:
            groups.append({"rep": output, "count": 1})
    
    total_snippets = len(generated_codes)
    most_common_count = max(group["count"] for group in groups)
    consensus_rate = (most_common_count / total_snippets) * 100
    unique_implementations = len(groups)
    
    similarity_metrics = {
        "consensus_rate": consensus_rate,
        "unique_implementations": unique_implementations,
        "total_snippets": total_snippets,
        "most_common_count": most_common_count
    }
    
    return similarity_metrics

def outputs_equal(o1, o2):
    """
    Compare two outputs for equality.
    For pandas DataFrames or Series, use the appropriate .equals() method.
    For all other types, use the standard equality operator.
    """
    # If both outputs are DataFrames
    if isinstance(o1, pd.DataFrame) and isinstance(o2, pd.DataFrame):
        return o1.equals(o2)
    # If both outputs are Series
    elif isinstance(o1, pd.Series) and isinstance(o2, pd.Series):
        return o1.equals(o2)
    else:
        return o1 == o2


def match_formula_with_confidence(prompt, formula_dictionary, similarity_threshold=0.6):
    """
    Match a prompt to a formula with confidence scoring.
    
    Args:
        prompt (str): User prompt for data transformation
        formula_dictionary (dict): Dictionary of HR formulas and their details
        similarity_threshold (float): Threshold for confidence to consider a match valid
    
    Returns:
        tuple: (matched_metric, matched_formula, confidence) or (None, None, 0)
    """
    import re
    from collections import Counter
    
    # Clean and normalize the prompt
    clean_prompt = prompt.lower().strip()
    
    # Keywords that indicate a calculation or formula is needed
    calculation_indicators = [
        "calculate", "computation", "formula", "ratio", "rate", "percentage", 
        "average", "mean", "total", "sum", "find", "determine", "measure", "metric",
        "per employee", "per month", "per department"
    ]
    
    # Keywords that indicate no formula is needed (general data exploration)
    non_calculation_indicators = [
        "show me", "display", "list", "all", "every", "each", "details of", 
        "information about", "data for", "overview", "summary", "tell me about"
    ]
    
    # Check if this is likely a calculation request
    calculation_words = sum(1 for word in calculation_indicators if word in clean_prompt)
    non_calculation_words = sum(1 for word in non_calculation_indicators if word in clean_prompt)
    
    # If more non-calculation indicators than calculation ones and no explicit calculation terms, 
    # this is probably not a formula request
    if non_calculation_words > calculation_words and not any(word in clean_prompt for word in ["calculate", "formula", "ratio", "rate"]):
        return None, None, 0
    
    # Prepare for metric matching
    best_match = None
    best_score = 0
    best_metric = None
    
    # Extract words from the prompt for better matching
    prompt_words = set(re.findall(r'\b\w+\b', clean_prompt))
    
    # For each metric in the dictionary
    for metric, details in formula_dictionary.items():
        metric_lower = metric.lower()
        metric_words = set(re.findall(r'\b\w+\b', metric_lower))
        
        # Direct match - exact phrase appears in prompt
        if metric_lower in clean_prompt:
            score = 1.0  # Perfect match
            if score > best_score:
                best_score = score
                best_match = details
                best_metric = metric
                continue
        
        # Word overlap match
        # Calculate Jaccard similarity between prompt words and metric words
        if metric_words:
            intersection = prompt_words.intersection(metric_words)
            union = prompt_words.union(metric_words)
            score = len(intersection) / len(union) if union else 0
            
            # Boost score if key metric words are present
            key_words = [word for word in metric_words if len(word) > 3]  # Consider words longer than 3 chars as key
            key_intersection = [word for word in key_words if word in prompt_words]
            if key_words and len(key_intersection) / len(key_words) > 0.5:
                score += 0.2  # Boost if most key words are present
                
            # Boost score if description contains matching terms
            description = details.get('description', '').lower()
            description_match = sum(1 for word in prompt_words if word in description) / len(prompt_words) if prompt_words else 0
            score += description_match * 0.1
                
            # Update best match if this is better
            if score > best_score:
                best_score = score
                best_match = details
                best_metric = metric
    
    # Only return a match if confidence exceeds threshold
    if best_score >= similarity_threshold:
        return best_metric, best_match, best_score
    
    return None, None, 0


def load_formula_dictionary(path=None):
    """
    Load HR formulas from config file or use defaults
    
    Args:
        path (str, optional): Path to JSON formula configuration file
        
    Returns:
        dict: Dictionary of HR metrics and their formulas
    """
    # Default formula dictionary from environment
    formula_path = path or os.getenv("FORMULA_CONFIG_PATH")
    
    try:
        if formula_path and os.path.exists(formula_path):
            with open(formula_path, 'r') as f:
                return json.load(f)
    except Exception as e:
        logger.warning(f"Error loading formula dictionary: {str(e)}")
    
    # Default hard-coded formulas as fallback
    return {
        "Attrition Rate": {
            "formula": "(Number of Employees Left During Period / Average Number of Employees During Period) * 100%",
            "description": "Percentage of staff who left over a time period"
        },
        "Monthly Attrition Rate": {
            "formula": "(Number of Monthly Departures / Average Monthly Headcount) * 100%",
            "description": "Monthly percentage of workforce that leaves the organization"
        },
        "Department-Specific Attrition": {
            "formula": "(Number of Departures in Department / Average Department Headcount) * 100%",
            "description": "Attrition rate focused on specific departments"
        },
        "Voluntary Attrition Rate": {
            "formula": "(Number of Voluntary Departures / Average Number of Employees) * 100%",
            "description": "Percentage of employees who left by choice"
        },
        "Involuntary Attrition Rate": {
            "formula": "(Number of Involuntary Departures / Average Number of Employees) * 100%",
            "description": "Percentage of employees who were terminated"
        },
        "First-Year Attrition Rate": {
            "formula": "(Number of New Hires Who Left Within First Year / Total New Hires) * 100%",
            "description": "Percentage of new employees who leave within their first year"
        },
        "Turnover Rate": {
            "formula": "(Number of Separations / Total Number of Employees at Start of Period) * 100%",
            "description": "Similar to attrition but counts all separations"
        },
        "Absenteeism Rate": {
            "formula": "(Total Absent Days / (Average Number of Employees * Work Days in Period)) * 100%",
            "description": "Percentage of workdays lost to absence"
        },
        "Overtime Cost Ratio": {
            "formula": "(Overtime Pay / Total Regular Payroll) * 100%",
            "description": "How much extra was paid in overtime vs. regular wages"
        },
        "Labor Cost as % of Revenue": {
            "formula": "(Total Payroll Cost / Total Revenue) * 100%",
            "description": "Portion of revenue spent on payroll"
        },
        "Cost per Hire": {
            "formula": "Total Recruitment Costs / Number of New Hires",
            "description": "Average cost to recruit each new employee"
        },
        "Training Cost per Employee": {
            "formula": "Total Training Expenses / Average Number of Employees",
            "description": "Average training spend per employee"
        },
        "Average Salary": {
            "formula": "Total Salary Expense / Average Number of Employees",
            "description": "Mean salary paid per employee"
        },
        "Benefit Cost Ratio": {
            "formula": "(Total Benefits Cost / Total Payroll Cost) * 100%",
            "description": "Percentage of payroll spent on benefits (insurance, PF, etc.)"
        },
        "Revenue per Employee": {
            "formula": "Total Revenue / Average Number of Employees",
            "description": "How much revenue each employee generates on average"
        },
        "Labor Efficiency Ratio": {
            "formula": "Total Revenue / Total Payroll Cost",
            "description": "Measures how much revenue is generated for each dollar spent on payroll"
        },
        "Payroll to Operating Expense Ratio": {
            "formula": "(Total Payroll Cost / Total Operating Expenses) * 100%",
            "description": "Percentage of operating expenses allocated to payroll costs"
        },
        "Average Hourly Cost": {
            "formula": "Total Payroll Cost / Total Hours Worked",
            "description": "Average cost per hour of employee labor"
        },
        "Overtime Percentage": {
            "formula": "(Overtime Hours / Total Hours Worked) * 100%",
            "description": "Percentage of total work hours that are overtime"
        },
        "Compensation to Revenue Ratio": {
            "formula": "(Total Compensation / Total Revenue) * 100%",
            "description": "Percentage of revenue spent on total employee compensation"
        },
        "Benefit Utilization Rate": {
            "formula": "(Number of Employees Using Benefits / Total Number of Eligible Employees) * 100%",
            "description": "Percentage of eligible employees actually using provided benefits"
        },
        "Average Performance Incentive": {
            "formula": "Total Performance Incentives / Number of Employees Receiving Incentives",
            "description": "Average bonus paid to employees who receive performance incentives"
        },
        "Tax Burden Ratio": {
            "formula": "(Total Tax Deductions / Total Gross Pay) * 100%",
            "description": "Percentage of gross pay going to employment taxes"
        },
        "Time-to-Fill": {
            "formula": "Sum of Days Positions Vacant / Number of Positions Filled",
            "description": "Average number of days to fill an open position"
        },
        "Payroll Error Rate": {
            "formula": "(Number of Payroll Errors / Total Number of Payments) * 100%",
            "description": "Percentage of payments with errors requiring correction"
        },
        "Retention Rate": {
            "formula": "((Number of Employees at Start - Number of Departures) / Number of Employees at Start) * 100%",
            "description": "Percentage of employees retained during a period"
        },
        "Staff Loan Utilization Rate": {
            "formula": "(Number of Employees with Active Loans / Total Number of Employees) * 100%",
            "description": "Percentage of employees currently repaying staff loans"
        },
        "Average Loan Recovery Period": {
            "formula": "Total Loan Amount / Average Monthly Staff Loan Recovery",
            "description": "Average time (in months) to recover full staff loan amount"
        },
        "Allowance to Base Pay Ratio": {
            "formula": "(Total Allowances / Total Base Pay) * 100%",
            "description": "Percentage of additional allowances relative to base salary"
        },
        "Leave Utilization Rate": {
            "formula": "(Total Leave Availed / Total Leave Entitled) * 100%",
            "description": "Percentage of entitled leave actually taken by employees"
        },
        "Leave Without Pay Rate": {
            "formula": "(Total Leave Without Pay Days / Total Working Days) * 100%",
            "description": "Percentage of working days lost to unpaid leave"
        },
        "Department Payroll Distribution": {
            "formula": "(Department Payroll Cost / Total Payroll Cost) * 100%",
            "description": "Percentage of total payroll allocated to specific department"
        },
        "Net-to-Gross Pay Ratio": {
            "formula": "(Total Net Pay / Total Gross Pay) * 100%",
            "description": "Percentage of gross pay that employees actually receive after deductions"
        },
        "Retirement Contribution Rate": {
            "formula": "(Total Retirement Benefits Paid / Total Payroll Cost) * 100%",
            "description": "Percentage of payroll allocated to retirement benefits"
        },
        "Medicare Tax Ratio": {
            "formula": "(Total Medicare Tax Deductions / Total Payroll Cost) * 100%",
            "description": "Percentage of payroll going to Medicare taxes"
        },
        "Social Security Tax Ratio": {
            "formula": "(Total Social Security Tax Deductions / Total Payroll Cost) * 100%",
            "description": "Percentage of payroll going to Social Security taxes"
        },
        "Federal Withholding Ratio": {
            "formula": "(Total Federal Withholding Tax / Total Payroll Cost) * 100%",
            "description": "Percentage of payroll withheld for federal income tax"
        },
        "Payroll Processing Cost": {
            "formula": "Total Payroll Department Cost / Number of Employees",
            "description": "Cost of maintaining payroll operations per employee"
        },
        "Employee Expense Ratio": {
            "formula": "(Total Employee-Related Expenses / Total Revenue) * 100%",
            "description": "Percentage of revenue spent on all employee-related costs"
        },
        "Average Tenure": {
            "formula": "Sum of All Employee Service Years / Total Number of Current Employees",
            "description": "Average number of years employees have been with the company"
        },
        "Cost of Turnover": {
            "formula": "(Cost per Hire + Training Cost per Employee) * Number of Replacements",
            "description": "Total cost of replacing employees who have left"
        },
        "Grade Distribution": {
            "formula": "(Number of Employees in Grade / Total Number of Employees) * 100%",
            "description": "Percentage of workforce at each pay grade level"
        },
        "Pay Gap Ratio": {
            "formula": "Average Salary of Group A / Average Salary of Group B",
            "description": "Comparison of average pay between different employee groups"
        },
        "Internal Equity Ratio": {
            "formula": "Highest Salary in Department / Lowest Salary in Department",
            "description": "Measure of pay disparity within a department"
        },
        "External Competitiveness Ratio": {
            "formula": "Company Average Salary / Industry Average Salary",
            "description": "How company compensation compares to industry standards"
        },
        "Promotion Rate": {
            "formula": "(Number of Promotions / Average Number of Employees) * 100%",
            "description": "Percentage of workforce promoted during a period"
        },
        "Cost-Per-Termination": {
            "formula": "Total Severance and Exit Costs / Number of Terminations",
            "description": "Average cost associated with each employee termination"
        },
        "Average Time-to-Promotion": {
            "formula": "Sum of Time to Promotion for All Promoted Employees / Number of Promotions",
            "description": "Average time taken for employees to receive a promotion"
        },
        "Payroll Accuracy Rate": {
            "formula": "((Total Payments - Number of Corrections) / Total Payments) * 100%",
            "description": "Percentage of payroll entries processed without errors"
        },
        "Time-to-Productivity": {
            "formula": "Average Days From Hire Date Until Employee Reaches Full Productivity",
            "description": "Average time for new hires to reach expected performance levels"
        }
    }


def create_column_mapping(standard_template):
    """
    Creates a mapping of column headers to their descriptions and the formulas they can be used to calculate.
    
    Args:
        standard_template (list): List of column headers
        
    Returns:
        dict: Dictionary mapping column headers to descriptions and applicable formulas
    """
    column_mapping = {
        "Employee ID": {
            "description": "Unique identifier for each employee",
            "related_formulas": ["Retention Rate", "Average Tenure", "Promotion Rate"]
        },
        "Employee Name": {
            "description": "Full name of the employee",
            "related_formulas": []
        },
        "Date of Birth": {
            "description": "Employee's date of birth",
            "related_formulas": []
        },
        "Social Security Number": {
            "description": "Employee's SSN for tax purposes",
            "related_formulas": ["Federal Withholding Ratio", "Medicare Tax Ratio", "Social Security Tax Ratio"]
        },
        "Bank Account Number": {
            "description": "Account for salary deposits",
            "related_formulas": []
        },
        "Department": {
            "description": "Employee's assigned department",
            "related_formulas": ["Department-Specific Attrition", "Department Payroll Distribution", "Internal Equity Ratio"]
        },
        "Designation": {
            "description": "Employee's job title/role",
            "related_formulas": ["External Competitiveness Ratio"]
        },
        "Grade": {
            "description": "Employee's salary grade/level",
            "related_formulas": ["Grade Distribution", "Pay Gap Ratio"]
        },
        "Date of Employment": {
            "description": "When employee joined the company",
            "related_formulas": ["Average Tenure", "First-Year Attrition Rate", "Time-to-Promotion", "Average Time-to-Productivity"]
        },
        "Date of Departure": {
            "description": "When employee left the company",
            "related_formulas": ["Attrition Rate", "Monthly Attrition Rate", "Voluntary Attrition Rate", "Involuntary Attrition Rate", "Turnover Rate"]
        },
        "Employment Status": {
            "description": "Active, terminated, on leave, etc.",
            "related_formulas": ["Voluntary Attrition Rate", "Involuntary Attrition Rate"]
        },
        "Payment Reference Number": {
            "description": "Unique payment transaction ID",
            "related_formulas": ["Payroll Error Rate", "Payroll Accuracy Rate"]
        },
        "Payment Reference Date": {
            "description": "Date when payment was processed",
            "related_formulas": ["Monthly Attrition Rate"]
        },
        "Actual Net Pay": {
            "description": "Final pay amount after all deductions",
            "related_formulas": ["Net-to-Gross Pay Ratio", "Average Salary"]
        },
        "Master Total Deduction": {
            "description": "Sum of all standard deductions",
            "related_formulas": ["Net-to-Gross Pay Ratio", "Tax Burden Ratio"]
        },
        "Actual Total Deduction": {
            "description": "Sum of all actual deductions applied",
            "related_formulas": ["Net-to-Gross Pay Ratio", "Tax Burden Ratio", "Benefit Cost Ratio"]
        },
        "Actual Total Allowance": {
            "description": "Sum of all allowances paid",
            "related_formulas": ["Allowance to Base Pay Ratio", "Total Compensation"]
        },
        "Leave Without Pay": {
            "description": "Days of unpaid leave taken",
            "related_formulas": ["Leave Without Pay Rate", "Absenteeism Rate"]
        },
        "Leave Availed": {
            "description": "Days of paid leave taken",
            "related_formulas": ["Leave Utilization Rate", "Absenteeism Rate"]
        },
        "Federal Withholding Tax Deduction": {
            "description": "Amount deducted for federal income tax",
            "related_formulas": ["Federal Withholding Ratio", "Tax Burden Ratio"]
        },
        "Medicare Tax Deduction": {
            "description": "Amount deducted for Medicare",
            "related_formulas": ["Medicare Tax Ratio", "Tax Burden Ratio"]
        },
        "Social Security Tax Deduction": {
            "description": "Amount deducted for Social Security",
            "related_formulas": ["Social Security Tax Ratio", "Tax Burden Ratio"]
        },
        "Performance Incentive": {
            "description": "Bonus based on employee performance",
            "related_formulas": ["Average Performance Incentive", "Total Compensation"]
        },
        "Retirement Benefit Pay Amount": {
            "description": "Employer contribution to retirement plans",
            "related_formulas": ["Retirement Contribution Rate", "Benefit Cost Ratio", "Benefit Utilization Rate"]
        },
        "Staff Loan Recovery": {
            "description": "Loan repayment deducted from salary",
            "related_formulas": ["Staff Loan Utilization Rate", "Average Loan Recovery Period"]
        },
        "Bi-Week/Month": {
            "description": "Payment period indicator",
            "related_formulas": ["Monthly Attrition Rate", "Average Hourly Cost"]
        },
        "Payment Approver": {
            "description": "Person who approved the payment",
            "related_formulas": ["Payroll Accuracy Rate"]
        },
        "Staff Loan Recovery Bi-Week/Month": {
            "description": "Loan recovery per payment period",
            "related_formulas": ["Average Loan Recovery Period", "Staff Loan Utilization Rate"]
        }
    }
    
    return column_mapping


def generate_pandas_code_with_redundancy_and_explanation(headers, preview_rows, prompt, column_types, num_calls=3):
    formula_dictionary = load_formula_dictionary()
    matched_metric, matched_formula, confidence = match_formula_with_confidence(prompt, formula_dictionary)

    standard_template = [
        "Employee ID", "Employee Name", "Date of Birth", "Social Security Number", 
        "Bank Account Number", "Department", "Designation", "Grade", "Date of Employment", 
        "Date of Departure", "Employment Status", "Payment Reference Number", 
        "Payment Reference Date", "Actual Net Pay", "Master Total Deduction", 
        "Actual Total Deduction", "Actual Total Allowance", "Leave Without Pay", 
        "Leave Availed", "Federal Withholding Tax Deduction", "Medicare Tax Deduction", 
        "Social Security Tax Deduction", "Performance Incentive", "Retirement Benefit Pay Amount", 
        "Staff Loan Recovery", "Bi-Week/Month", "Payment Approver", 
        "Staff Loan Recovery Bi-Week/Month"
    ]
    
    column_mapping = create_column_mapping(standard_template)

    generated_codes = []
    generated_explanations = []

    client = openai.OpenAI()

    system_prompt = (
        """You are a specialized Python assistant that generates accuratePandas code and comprehensive explanations based on user prompts.

IMPORTANT RULES:
1. Generate valid Pandas code that solves the user's data manipulation task.
2. The dataset is already loaded in a DataFrame named `df`. Never redefine `df` or load data.
3. Always return the output DataFrame as `result_df`. No print statements, no displays.
4. Provide a DETAILED explanation including a clear formula, step-by-step breakdown, columns used, business context, potential edge cases, limitations, and result interpretation.
5. Format your response as follows:
```python
# Your pandas code here
```
EXPLANATION: Detailed explanation covering all points above.

6. Use proper Pandas syntax appropriate for provided column data types.
7. Handle potential errors.
8. For date operations, ensure proper parsing and formatting.
9. Use efficient vectorized operations."""
    )

    column_context = "Column descriptions and applicable formulas:\n"
    for header in headers:
        if header in column_mapping:
            mapping = column_mapping[header]
            column_context += f"- {header}: {mapping['description']}\n"
            if mapping['related_formulas']:
                column_context += f"  Can be used in: {', '.join(mapping['related_formulas'])}\n"

    for i in range(num_calls):
        if matched_formula:
            logger.info(f"Found matching formula for '{matched_metric}' with confidence {confidence:.2f}: {matched_formula['formula']}")
            user_message = (
                f"The dataset has columns: {headers}. First few rows:\n{preview_rows}\n\n"
                f"{column_context}\n\n" 
                f"Prompt: {prompt}\n\n"
                f"Column types:\n{column_types}\n\n"
                f"IMPORTANT: Use the following formula for calculation:\n"
                f"Metric: {matched_metric}\n"
                f"Formula: {matched_formula['formula']}\n"
                f"Description: {matched_formula['description']}"
            )
        else:
            logger.info(f"No matching formula found for prompt: '{prompt}'")
            user_message = (
                f"The dataset has columns: {headers}. First few rows:\n{preview_rows}\n\n"
                f"Prompt: {prompt}\n\n"
                f"Column types:\n{column_types}"
            )

        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_message}],
            # temperature=0.0
        )

        full_response = response.choices[0].message.content.strip()

        if "```python" in full_response:
            code_section = full_response.split("```python")[1].split("```")[0].strip()
        elif "```" in full_response:
            code_section = full_response.split("```")[1].strip()
        else:
            parts = full_response.split("\n\n")
            code_section = parts[0]

        explanation = full_response.split("EXPLANATION:")[1].strip() if "EXPLANATION:" in full_response else ""

        generated_codes.append(code_section)
        generated_explanations.append(explanation)

    similarity_metrics = calculate_code_similarity(generated_codes)

    logger.info(f"Code similarity metrics: {similarity_metrics}")
    print(f"Code consensus rate: {similarity_metrics['consensus_rate']}%")
    print(f"Using predefined formula: {'Yes - ' + matched_metric if matched_formula else 'No'}")

    selected_code, selected_explanation = evaluate_and_select_code_with_explanation(
        generated_codes, generated_explanations, headers, preview_rows, prompt, column_types
    )

    return selected_code, selected_explanation, generated_codes, similarity_metrics

def evaluate_and_select_code_with_explanation(generated_codes, generated_explanations, headers, preview_rows, prompt, column_types):
    """
    Uses another LLM call to evaluate and select the best code from multiple generated options.
    
    Returns:
        tuple: (selected_code, selected_explanation)
    """
    client = openai.OpenAI()
    
    system_prompt = """You are an expert Python and Pandas code evaluator. You will be given multiple code snippets and their explanations that attempt to solve the same data manipulation task. Your job is to:

1. Analyze each code snippet for correctness, efficiency, and alignment with the task
2. Identify any errors or potential issues
3. Select the best code snippet that correctly accomplishes the task
4. If multiple snippets are correct, choose the most efficient and readable one
5. If all snippets have issues, select the one that can be most easily fixed
6. Create a CONCISE explanation in markdown format that includes:
   - **Formula/Logic**: *Start with a clear mathematical expression or algorithm in markdown italics/bold where applicable*
   - **Transformation**: A brief description of what the code does to the data
   - **Key Columns**: Which columns are being used and how they're transformed
   - **Purpose**: The business context in 1-2 sentences
   - **Notes**: Any important limitations or considerations (if applicable)
   - **Examples**: At least 2 concrete examples showing before and after values to illustrate the transformation

For the Examples section, include a clear tabular representation showing sample input and output data, like this:

**Before transformation:**
| Column A | Column B | Column C |
|---------|---------|---------|
| value1  | value2  | value3  |
| value4  | value5  | value6  |

**After transformation:**
| Column A | Column B | Result |
|---------|---------|---------|
| value1  | value2  | result1 |
| value4  | value5  | result2 |

Return your response in this format:
CODE: [selected code here]
EXPLANATION: 
## Data Transformation Summary
**Formula/Logic**: *[mathematical expression or algorithm]*

**Transformation**: [Brief description]

**Key Columns**: [Columns used and how]

**Purpose**: [Business context]

**Examples**: 
[Include tabular before/after examples]

**Notes**: [Important limitations - optional]

"""
    
    code_snippets_text = ""
    for i, (code, explanation) in enumerate(zip(generated_codes, generated_explanations)):
        code_snippets_text += f"\nCode Snippet {i+1}:\n```python\n{code}\n```\n"
        code_snippets_text += f"Explanation {i+1}: {explanation}\n"
    
    user_message = f"""
Task: {prompt}

Dataset Information:
- Columns: {headers}
- Preview rows: {preview_rows}
- Column types: {column_types}

{code_snippets_text}

Analyze these code snippets and explanations, then return the best code and a CONCISE markdown-formatted explanation as specified in the instructions. Make sure to include at least 2 practical examples showing before and after values to help users understand how the transformation works.
"""

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_message}],
        temperature=0.0
    )

    full_response = response.choices[0].message.content.strip()
    
    # Extract selected code and explanation
    if "CODE:" in full_response and "EXPLANATION:" in full_response:
        code_part = full_response.split("CODE:")[1].split("EXPLANATION:")[0].strip()
        explanation_part = full_response.split("EXPLANATION:")[1].strip()
    else:
        # Fallback if formatting not followed
        parts = full_response.split("\n\n")
        code_part = parts[0]
        explanation_part = "\n\n".join(parts[1:]) if len(parts) > 1 else ""
    
    # Remove any markdown code block syntax if present
    if "```python" in code_part:
        code_part = code_part.split("```python")[1].split("```")[0].strip()
    elif "```" in code_part:
        code_part = code_part.split("```")[1].split("```")[0].strip()
        
    print("Selected Code:", code_part)
    print("Selected Explanation:", explanation_part)
        
    return code_part, explanation_part

# ALLOWED FILE TYPES WHICH CAN BE PROCESSED IN THE WEBSITE
ALLOWED_FILE_TYPES = {  
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",  # .xlsx
    "application/vnd.ms-excel"  # .xls
}

# PROCESS FILE BY GENERATING PANDAS CODE AND EXECUTING IT 
@router.post("/process-file")
def process_file(
    prompt: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    contents = file.file.read()

    # Detect file type
    mime = magic.Magic(mime=True)
    file_type = mime.from_buffer(contents[:2048])  # Check first 2KB

    # Load DataFrame
    if file_type == "text/csv":
        df = pd.read_csv(io.BytesIO(contents))
    elif file_type in ALLOWED_FILE_TYPES:
        df = pd.read_excel(io.BytesIO(contents), engine="openpyxl")
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format")

    # Debug: Print original DataFrame
    print("Original DataFrame before processing:\n", df.head())

    if df.empty:
        return JSONResponse(content={"error": "Uploaded file contains no data."}, status_code=400)

    # Extract headers and preview rows
    headers = list(df.columns)
    preview_rows = df.head(5).to_dict(orient="records")

    # Infer column types
    column_types = infer_column_types(headers, preview_rows)
    print("Column types:", column_types)
    
    # Generate Pandas code using multi-LLM approach with explanations
    generated_code, explanation, all_codes, similarity_metrics = generate_pandas_code_with_redundancy_and_explanation(
        headers, preview_rows, prompt, column_types
    )

    # Debug: Print generated Pandas code
    print(f"Selected Pandas Code:\n{generated_code}")
    print(f"Explanation:\n{explanation}")

    # Prepare execution environment
    exec_globals = {"df": df.copy(), "pd": pd}
    exec_globals["result_df"] = df.copy()  # Ensure result_df exists

    # Execute generated Pandas code
    try:
        exec(generated_code, exec_globals)
    except Exception as e:
        # If the selected code fails, try each of the generated codes until one works
        print(f"Selected code execution failed with error: {str(e)}")
        for i, code in enumerate(all_codes):
            if code == generated_code:
                continue  # Skip the one we already tried
                
            print(f"Trying alternative code #{i+1}")
            try:
                exec_globals = {"df": df.copy(), "pd": pd}
                exec_globals["result_df"] = df.copy()
                exec(code, exec_globals)
                generated_code = code  # Use this successful code
                print(f"Successfully executed alternative code #{i+1}")
                break
            except Exception as alt_e:
                print(f"Alternative code #{i+1} failed with error: {str(alt_e)}")
        else:  # This executes if the for loop completes without a break
            return JSONResponse(content={"error": f"All code execution attempts failed. Original error: {str(e)}"}, status_code=400)

    # Extract 'result_df' safely
    result_df = exec_globals.get("result_df")

    if result_df is None:
        return JSONResponse(content={"error": "Generated code did not produce a valid DataFrame."}, status_code=400)

    # Ensure result_df is a DataFrame
    if isinstance(result_df, pd.Series):
        result_df = result_df.to_frame()

    # Debug: Print processed DataFrame
    print("Processed DataFrame after execution:\n", result_df)

    if result_df.empty:
        return JSONResponse(content={"error": "Processed DataFrame is empty."}, status_code=400)

    # Convert DataFrame to CSV
    csv_string = result_df.to_csv(index=False)

    # Return response with similarity metrics and explanation
    return JSONResponse(
        content={
            "generated_code": generated_code,
            "explanation": explanation,
            "csv_output": csv_string,
            "code_consensus": similarity_metrics
        }
    )


# Update the process-file-by-path endpoint to include similarity metrics and explanation
@router.post("/process-file-by-path")
def process_file_by_path(
    filePath: str = Form(...),
    prompt: str = Form(...),
    db: Session = Depends(get_db)
):
    """Process a file that's already on the server using the full file path."""
    logger.info(f"Looking for file at: {filePath}")
    if not os.path.exists(filePath):
        return JSONResponse(
            content={"error": f"File not found: {filePath}"},
            status_code=404
        )

    
    try:
        with open(filePath, "rb") as f:
            contents = f.read()
    except Exception as e:
        return JSONResponse(
            content={"error": f"Error reading file: {str(e)}"},
            status_code=500
        )

    mime = magic.Magic(mime=True)
    file_type = mime.from_buffer(contents[:2048])  # Check first 2KB

    # Determine the file extension
    file_ext = os.path.splitext(filePath)[1].lower()

    # Read file into a DataFrame based on MIME type and extension
    if file_type == "text/csv":
        df = pd.read_csv(io.BytesIO(contents))
    elif file_type in ALLOWED_FILE_TYPES or file_ext in [".xlsm", ".xlsx"]:
        df = pd.read_excel(io.BytesIO(contents), engine="openpyxl")
    else:
        return JSONResponse(
            content={"error": f"Unsupported file format: {file_type}"},
            status_code=400
        )

    print("Original DataFrame before processing:\n", df.head())

    if df.empty:
        return JSONResponse(content={"error": "File contains no data."}, status_code=400)

    headers = list(df.columns)
    preview_rows = df.head(5).to_dict(orient="records")

    column_types = infer_column_types(headers, preview_rows)
    print("Column types:", column_types)
    
    # Generate Pandas code using multi-LLM approach with explanations
    generated_code, explanation, all_codes, similarity_metrics = generate_pandas_code_with_redundancy_and_explanation(
        headers, preview_rows, prompt, column_types
    )

    print(f"Selected Pandas Code:\n{generated_code}")
    print(f"Explanation:\n{explanation}")
    print(f"Code consensus rate: {similarity_metrics['consensus_rate']}%")

    exec_globals = {"df": df.copy(), "pd": pd}
    exec_globals["result_df"] = df.copy()

    try:
        exec(generated_code, exec_globals)
    except Exception as e:
        # If the selected code fails, try each of the generated codes until one works
        print(f"Selected code execution failed with error: {str(e)}")
        for i, code in enumerate(all_codes):
            if code == generated_code:
                continue  # Skip the one we already tried
                
            print(f"Trying alternative code #{i+1}")
            try:
                exec_globals = {"df": df.copy(), "pd": pd}
                exec_globals["result_df"] = df.copy()
                exec(code, exec_globals)
                generated_code = code  # Use this successful code
                print(f"Successfully executed alternative code #{i+1}")
                break
            except Exception as alt_e:
                print(f"Alternative code #{i+1} failed with error: {str(alt_e)}")
        else:  # This executes if the for loop completes without a break
            return JSONResponse(content={"error": f"All code execution attempts failed. Original error: {str(e)}"}, status_code=400)

    result_df = exec_globals.get("result_df")
    if result_df is None:
        return JSONResponse(content={"error": "Generated code did not produce a valid DataFrame."}, status_code=400)

    if isinstance(result_df, pd.Series):
        result_df = result_df.to_frame()

    print("Processed DataFrame after execution:\n", result_df)

    if result_df.empty:
        return JSONResponse(content={"error": "Processed DataFrame is empty."}, status_code=400)

    csv_string = result_df.to_csv(index=False)

    return JSONResponse(
        content={
            "generated_code": generated_code,
            "explanation": explanation,
            "csv_output": csv_string,
            "code_consensus": similarity_metrics
        }
    )


# Update Workflow creation to include explanations
@router.post("/create")
def create_workflow(
    workflow_name: str = Form(...), 
    pandas_scripts: str = Form("[]"), # Expecting JSON string to match execution format
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user = db.query(User).filter(User.email == current_user["sub"]).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid user authentication")
    
    print(f"Pandas code: {pandas_scripts}")

    try:
        pandas_scripts_list = json.loads(pandas_scripts)  # Ensure it is a list of dictionaries
        if not isinstance(pandas_scripts_list, list):
            raise ValueError("Invalid format, expected a list of scripts.")
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid pandas_scripts format, must be a JSON list.")
    
    # Create new workflow entry with workflow_name
    workflow = Workflow(workflow_name=workflow_name, pandas_scripts=pandas_scripts_list, created_by=user.id)
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    
    return {
        "message": "Workflow created successfully", 
        "workflow_id": workflow.id, 
        "workflow_name": workflow.workflow_name,
        "pandas_scripts": workflow.pandas_scripts
    }


@router.get("/user/workflows")
def get_user_workflows(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user = db.query(User).filter(User.email == current_user["sub"]).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid user authentication")
    
    workflows = db.query(Workflow).filter(Workflow.created_by == user.id).all()
    
    return {
        "user_id": user.id,
        "email": user.email,
        "workflows": [
            {
                "id": workflow.id,
                "workflow_name": workflow.workflow_name,
                "created_by": workflow.created_by
            } for workflow in workflows
        ]
    }


# Update apply-workflow endpoint to include explanations
@router.post("/apply-workflow")
def apply_workflow(
    workflow_id: int = Form(...),
    file_path: str = Form(...),
    db: Session = Depends(get_db)
):
    # Fetch the workflow from the database
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    
    # Read the file from file path
    try:
        with open(file_path, "rb") as f:
            contents = f.read()
    except Exception as e:
        return JSONResponse(
            content={"error": f"Error reading file: {str(e)}"},
            status_code=500
        )
 
    # Detect file type
    mime = magic.Magic(mime=True)
    file_type = mime.from_buffer(contents[:2048])  # Check first 2KB
    file_ext = os.path.splitext(file_path)[1].lower()
    # Load DataFrame based on file type
    if file_type == "text/csv":
        df = pd.read_csv(io.BytesIO(contents))
    elif file_type in ALLOWED_FILE_TYPES or file_ext in [".xlsm", ".xlsx"]:
        df = pd.read_excel(io.BytesIO(contents), engine="openpyxl")
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format")
 
    # Debug: Print original DataFrame
    print("Original DataFrame before processing:\n", df.head())
 
    if df.empty:
        return JSONResponse(content={"error": "Uploaded file contains no data."}, status_code=400)
    
    num_rows1, col_rows1 = df.shape

    # Prepare dictionary to store results of each script
    script_results = []

    # Execute each script in workflow.pandas_scripts
    for script_info in workflow.pandas_scripts:
        script_name = script_info.get("name")
        script = script_info.get("script")
        explanation = script_info.get("explanation", "No explanation available")

        # Initialize execution environment with a fresh DataFrame copy
        exec_globals = {"pd": pd, "df": df.copy()}
        exec_globals["result_df"] = df.copy()  # Ensure result_df exists

        # Debug: Print the script being executed
        print(f"Executing script: {script_name}")

        try:
            # Execute the script on the dataframe
            exec(script, exec_globals)
        except Exception as e:
            script_results.append({
                script_name: {
                    "error": f"Error executing script: {str(e)}",
                    "explanation": explanation
                }
            })
            continue

        # Get the result DataFrame from execution
        result_df = exec_globals.get("result_df")

        if result_df is None:
            script_results.append({
                script_name: {
                    "error": "Generated code did not produce a valid DataFrame.",
                    "explanation": explanation
                }
            })
            continue

        num_rows2, col_rows2 = result_df.shape

        # Ensure result_df is a DataFrame and clean the data (replace NaN and inf values)
        if isinstance(result_df, pd.Series):
            result_df = result_df.to_frame()
        result_df = result_df.replace([float("inf"), float("-inf")], None)
        result_df = result_df.where(pd.notnull(result_df), None)

        script_results.append({
            script_name: {
                "data": result_df.to_csv(index=False),
                "explanation": explanation,
                "num_rows1": num_rows1, 
                "num_rows2": num_rows2
            }
        })

    # Return the results in structured JSON
    return JSONResponse(content={"message": "Workflow applied.", "results": script_results, })



@router.get("/{workflow_id}")
def get_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return WorkflowResponse.model_validate(workflow)