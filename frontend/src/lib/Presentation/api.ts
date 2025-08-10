import { SlideData } from "./types";

// Mock API function to simulate fetching data from the backend
export async function fetchPresentationData(): Promise<SlideData[]> {
  try {
    // Fetch data from our mock API endpoint
    const response = await fetch('/api/presentation-data');
    
    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error fetching presentation data:", error);
    throw error;
  }
}
