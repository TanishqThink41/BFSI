export interface EmployeeData {
  "Employee Number": number;
  // Support both field naming formats
  "Employee Master Data_Date of Birth"?: string;
  "Employee Master Data_Date of Departure"?: string;
  "Employee Master Data_Employee Name"?: string;
  "Date of Birth"?: string;
  "Date of Departure"?: string;
  "Employee Name"?: string;
  [key: string]: string | number | undefined; // For dynamic properties
}

export interface SlideData {
  title?: string;
  subtitle?: string;
  content?: string;
  summary?: string; // Added for the new format
  table?: EmployeeData[];
  graph_image?: string;
  pie_chart?: string; // Added for the new format
  [key: string]: any; // For dynamic properties
}
