def split_into_slides(data):
    slides = []
    table_data = data["table"]
    
    # First slide with title, subtitle, content, and first 4 rows
    first_slide = {
        "title": data["title"],
        "subtitle": data["subtitle"],
        "content": data["content"],
        "table": table_data[:4]
    }
    slides.append(first_slide)
    
    # Subsequent slides with up to 8 rows per slide
    for i in range(4, len(table_data), 8):
        slide = {
            "table": table_data[i:i + 8]
        }
        slides.append(slide)
    
    # Last slide: If it contains table data, add graph info
    slides[-1]["graph"] = data["graph"]

    return slides

# Example usage:
data = {
   "title": "Active Employees with Departure Dates",
   "subtitle": "List of active employees leaving soon",
   "table": [
      {
         "Employee Number": 1001,
         "Employee Master Data_Date of Birth": "1975-09-29",
         "Employee Master Data_Date of Departure": "2024-11-29",
         "Employee Master Data_Employee Name": "Lindsey Paul"
      },
      {
         "Employee Number": 1003,
         "Employee Master Data_Date of Birth": "1966-01-11",
         "Employee Master Data_Date of Departure": "2025-03-04",
         "Employee Master Data_Employee Name": "Laurie Martinez"
      },
      {
         "Employee Number": 1008,
         "Employee Master Data_Date of Birth": "1959-09-20",
         "Employee Master Data_Date of Departure": "2024-06-12",
         "Employee Master Data_Employee Name": "Amanda Jones MD"
      },
      {
         "Employee Number": 1009,
         "Employee Master Data_Date of Birth": "1993-11-29",
         "Employee Master Data_Date of Departure": "2024-10-12",
         "Employee Master Data_Employee Name": "Sean Martinez"
      },
      {
         "Employee Number": 1011,
         "Employee Master Data_Date of Birth": "1981-02-10",
         "Employee Master Data_Date of Departure": "2024-06-18",
         "Employee Master Data_Employee Name": "Debra Williams"
      },
      {
         "Employee Number": 1018,
         "Employee Master Data_Date of Birth": "1961-04-23",
         "Employee Master Data_Date of Departure": "2024-09-22",
         "Employee Master Data_Employee Name": "Kyle Webb"
      },
      {
         "Employee Number": 1020,
         "Employee Master Data_Date of Birth": "1976-12-05",
         "Employee Master Data_Date of Departure": "2024-10-16",
         "Employee Master Data_Employee Name": "Bill Bennett"
      },
      {
         "Employee Number": 1021,
         "Employee Master Data_Date of Birth": "1989-12-29",
         "Employee Master Data_Date of Departure": "2024-11-03",
         "Employee Master Data_Employee Name": "Zoe Perkins"
      },
      {
         "Employee Number": 1026,
         "Employee Master Data_Date of Birth": "1986-04-09",
         "Employee Master Data_Date of Departure": "2024-07-22",
         "Employee Master Data_Employee Name": "Brian Patterson"
      },
      {
         "Employee Number": 1038,
         "Employee Master Data_Date of Birth": "1990-05-20",
         "Employee Master Data_Date of Departure": "2024-10-31",
         "Employee Master Data_Employee Name": "Jared Phelps"
      },
      {
         "Employee Number": 1039,
         "Employee Master Data_Date of Birth": "1982-01-31",
         "Employee Master Data_Date of Departure": "2025-01-24",
         "Employee Master Data_Employee Name": "Jane Wilson"
      },
      {
         "Employee Number": 1042,
         "Employee Master Data_Date of Birth": "1968-10-11",
         "Employee Master Data_Date of Departure": "2024-08-13",
         "Employee Master Data_Employee Name": "Richard Hansen"
      },
      {
         "Employee Number": 1051,
         "Employee Master Data_Date of Birth": "1968-05-14",
         "Employee Master Data_Date of Departure": "2024-08-23",
         "Employee Master Data_Employee Name": "Andrew Gross"
      },
      {
         "Employee Number": 1059,
         "Employee Master Data_Date of Birth": "1993-01-29",
         "Employee Master Data_Date of Departure": "2024-05-26",
         "Employee Master Data_Employee Name": "Matthew Williams"
      },
      {
         "Employee Number": 1060,
         "Employee Master Data_Date of Birth": "1979-07-08",
         "Employee Master Data_Date of Departure": "2025-02-28",
         "Employee Master Data_Employee Name": "Jason Cochran"
      },
      {
         "Employee Number": 1072,
         "Employee Master Data_Date of Birth": "1959-09-24",
         "Employee Master Data_Date of Departure": "2024-04-02",
         "Employee Master Data_Employee Name": "Lance Cox"
      },
      {
         "Employee Number": 1077,
         "Employee Master Data_Date of Birth": "1972-07-24",
         "Employee Master Data_Date of Departure": "2024-04-14",
         "Employee Master Data_Employee Name": "Sarah Cain"
      },
      {
         "Employee Number": 1082,
         "Employee Master Data_Date of Birth": "1996-11-29",
         "Employee Master Data_Date of Departure": "2024-08-28",
         "Employee Master Data_Employee Name": "Katherine Odonnell"
      },
      {
         "Employee Number": 1084,
         "Employee Master Data_Date of Birth": "1988-10-17",
         "Employee Master Data_Date of Departure": "2024-12-16",
         "Employee Master Data_Employee Name": "Alexandra Russell"
      },
      {
         "Employee Number": 1090,
         "Employee Master Data_Date of Birth": "2002-09-18",
         "Employee Master Data_Date of Departure": "2024-04-16",
         "Employee Master Data_Employee Name": "Krista Adams"
      },
      {
         "Employee Number": 1095,
         "Employee Master Data_Date of Birth": "1961-07-04",
         "Employee Master Data_Date of Departure": "2024-06-21",
         "Employee Master Data_Employee Name": "Karen Mercado"
      }
   ],
   "content": "This visualization lists employees who are currently active and have a specified date of departure.",
   "graph": {
     "x_column": "Employee Master Data_Employee Name",
     "y_column": "Employee Master Data_Date of Departure"
   }
}

slides = split_into_slides(data)

# Printing slides for review
import json
print(json.dumps(slides, indent=4))
