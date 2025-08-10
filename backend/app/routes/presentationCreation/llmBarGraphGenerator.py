# from fastapi import APIRouter, UploadFile, File, Form
# from fastapi.responses import JSONResponse
# import pandas as pd
# import os
# import json
# import io
# import base64
# import matplotlib.pyplot as plt
# import matplotlib.dates as mdates
# from openai import OpenAI
# from dotenv import load_dotenv
# from app.utils.presentation import rule_based_analysis, llm_fallback, split_into_presentation_slides

# load_dotenv()

# # Load API key from environment variable
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
# router = APIRouter()

# # Define directories
# BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# OUTPUT_DIR = os.path.join(BASE_DIR, "output")

# # Ensure output directory exists
# os.makedirs(OUTPUT_DIR, exist_ok=True)

# # OpenAI Client
# client = OpenAI(api_key=OPENAI_API_KEY)


# def extract_graph_data(json_output):
#     """Extract the graph data dictionary dynamically from JSON output."""
#     for item in json_output:
#         if "graph" in item:
#             return item["graph"]  # Extract the graph data dynamically
#     return None  # Return None if no graph data found

# def extract_x_y_columns(graph_data):
#     """Extract dynamic X and Y column names from the graph data."""
#     if graph_data is None:
#         return None, None

#     keys = list(graph_data.keys())  # Get all keys dynamically
#     if len(keys) < 2:
#         return None, None

#     return keys[0], keys[1]

# def generate_bar_chart(graph_data):
#     """Generate a bar chart dynamically based on the extracted graph data."""
#     if not graph_data:
#         return None

#     x_column, y_column = extract_x_y_columns(graph_data)
#     if x_column is None or y_column is None:
#         return None

#     df = pd.DataFrame(graph_data)

#     try:
#         df[y_column] = pd.to_datetime(df[y_column])
#     except Exception:
#         pass  # Keep as is if not convertible

#     df = df.sort_values(by=y_column)

#     plt.figure(figsize=(10, 6))
#     plt.barh(df[x_column], df[y_column], color="skyblue")
#     plt.xlabel(x_column)
#     plt.ylabel(y_column)
#     plt.title(f"{x_column} vs {y_column}")

#     if pd.api.types.is_datetime64_any_dtype(df[y_column]):
#         plt.gca().yaxis.set_major_formatter(mdates.DateFormatter("%Y-%m-%d"))

#     plt.xticks(rotation=45)
#     plt.tight_layout()

#     buf = io.BytesIO()
#     plt.savefig(buf, format="png")
#     buf.seek(0)
#     encoded_image = base64.b64encode(buf.read()).decode("utf-8")
#     buf.close()

#     return encoded_image


# @router.post("/generate-graph/")
# async def visualize_excel(
#     query: str = Form(...),
#     panda_code: str = Form(...),
#     csv_data: str = Form(...),
#     # file_context: str = Form(...),
# ):
#     """
#     API to analyze and visualize a processed Excel file.
#     Returns structured insights including title, subtitle, table, content, and graph.
#     """
#     try:
#         # Apply rule-based analysis (currently disabled)
#         insights = False  # Placeholder for rule-based analysis

#         # If no rule-based insights, use LLM fallback
#         if not insights:

#             example_graph_data = """
#     graph_data = {
#     "Employee Names": ["Lindsey Paul", "Laurie Martinez"],
#     "Departure Dates": ["2024-11-29", "2025-03-04"]
# }

# """

#             prompt_code = """

#             Example(for this):
#                 data = pd.DataFrame({
#                     "Category": ["A", "B", "C", "D"],
#                     "Values": [10, 20, 15, 25]
#                 })

#                 # Generate Base64 encoded bar chart
#                 encoded_image = generate_bar_chart(data, "Category", "Values")

#             def generate_bar_chart(data, x_column, y_column):
#                 plt.figure(figsize=(8, 5))
#                 plt.bar(data[x_column], data[y_column], color="skyblue")
#                 plt.xlabel(x_column)
#                 plt.ylabel(y_column)
#                 plt.title(f"{x_column} vs {y_column}")
#                 plt.xticks(rotation=45)
#                 plt.tight_layout()

#                 buf = io.BytesIO()
#                 plt.savefig(buf, format="png")
#                 buf.seek(0)
#                 encoded_image = base64.b64encode(buf.read()).decode("utf-8")
#                 buf.close()
#                 return encoded_image
#             """

#             # File Context (JSON structure of data): {file_context}
#             prompt = f"""
#             I have a bot that takes user requirements and generates pandas code to produce the desired output.

#             User's Query: {query}
#             Generated Pandas Code: {panda_code}
#             He got this CSV data: {csv_data}

#             I need insights in the following format:
#             {{
#                 "title": "[A relevant title in max 6 words]",
#                 "subtitle": "[A relevant subtitle, one concise line]",
#                 "table": [Extracted table in JSON format from provided CSV],
#                 "content": "[A short description of what is being visualized]",
#                 "graph": "[Generate 2 key-value pairs, example: {example_graph_data} key with relevant names from user's query to use in this function: {prompt_code}]"
#             }}

#             Only return the insights in JSON in textual format, dont use markdown or any other formats, nothing else.
#             """

#             llm_output = llm_fallback(csv_data, prompt)
            
#             print(f"LLM output: {llm_output}")
#             # Ensure valid JSON response
#             try:
#                 llm_output = json.loads(llm_output) if isinstance(llm_output, str) else llm_output
#             except json.JSONDecodeError:
#                 return JSONResponse(content={"error": "Invalid JSON response from LLM."}, status_code=400)

#             graph_data = extract_graph_data([llm_output])
#             encoded_chart = generate_bar_chart(graph_data)
#             print(f"graph_data: {graph_data}")
#             print(f"encoded_chart: {encoded_chart}")
#             if encoded_chart:
#                 llm_output["graph_image"] = encoded_chart

#             slide_data = split_into_presentation_slides(llm_output)

#         return JSONResponse(content=slide_data)

#     except Exception as e:
#         return JSONResponse(content={"error": f"Failed to process file: {str(e)}"}, status_code=400)


import json
from fastapi import FastAPI, HTTPException, APIRouter, Form
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import List, Dict, Any
import openai
import os
import matplotlib.pyplot as plt
import io
import base64

app = FastAPI()

router = APIRouter()

# OpenAI API Key (set up securely in env variables)
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
class DataItem(BaseModel):
    generated_data: List[Dict[str, Any]]
    generated_data_count: int
    initial_data_count: int
    prompt: str

# OpenAI API Client
client = openai.OpenAI()

def create_pie_chart(labels, values, colors):
    fig, ax = plt.subplots()
    ax.pie(values, labels=labels, autopct='%1.1f%%', colors=colors, startangle=90)
    ax.axis('equal')  # Equal aspect ratio ensures that pie is drawn as a circle.
    
    img_buf = io.BytesIO()
    plt.savefig(img_buf, format='png')
    plt.close(fig)
    img_buf.seek(0)
    return base64.b64encode(img_buf.read()).decode('utf-8')

@router.post("/generate-pie-chart-data")
async def generate_pie_chart_data(data: List[DataItem]):
    try:
        results = []

        for item in data:
            prompt_text = f"""
            Given the prompt: "{item.prompt}", the total initial data count is {item.initial_data_count},
            so user is entering the prompt to get the inconsistency or get some specific data from the csv file,
            and the generated data count is {item.generated_data_count}, some of the csv rows from generated data are {item.generated_data}, 
            create a response with:
            - A relevant title
            - A subtitle
            - A summary explaining the context
            - Max first 4 rows(if no. of rows are strictly less than 8 else give all rows) table csv from data given, change column names to be more relevant for normal user to understand
            - Pie chart data with labels, values, and colors(use your brain and create a pie chart data if generated data count is less than 8 else use initial data count and generated data count ratio to create pie chart data)
            Format the response as JSON(no markdown, just textual JSON) with keys: title, subtitle, summary, table, pie_chart_data(labels, values, colors).
            """

            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": "You are a data visualization assistant."},
                    {"role": "user", "content": prompt_text}
                ],
                temperature=0.3
            )

            raw_output = response.choices[0].message.content.strip()

            try:
                output = json.loads(raw_output)
            except json.JSONDecodeError as e:
                raise HTTPException(status_code=500, detail=f"Invalid JSON from OpenAI: {str(e)}")

            if "pie_chart_data" not in output:
                raise HTTPException(status_code=500, detail="Missing 'pie_chart_data' in OpenAI response.")

            pie_chart_base64 = create_pie_chart(
                output["pie_chart_data"].get("labels", []), 
                output["pie_chart_data"].get("values", []), 
                output["pie_chart_data"].get("colors", [])
            )

            output["pie_chart"] = pie_chart_base64
            del output["pie_chart_data"]

            results.append(output)

        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))