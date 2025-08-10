import { SlideData, EmployeeData } from "./types";
import pptxgen from "pptxgenjs";

export async function generatePPTX(slides: SlideData[]): Promise<void> {
  // Create a new presentation
  const pres = new pptxgen();

  // Set presentation properties
  pres.title = "Employee Departure Report";
  pres.subject = "HR Report";
  pres.author = "Presentation Generator";

  try {
    // Process each slide
    slides.forEach((slideData, index) => {
      // Create a new slide
      const slide = pres.addSlide();

      // Set slide background
      slide.background = { color: "FFFFFF" };

      // Add title
      slide.addText(slideData.title || "Slide Title", {
        x: 0.5,
        y: 0.5,
        w: "90%",
        h: 0.8,
        fontSize: 24,
        color: "2b579a",
        bold: true,
      });

      // Add subtitle
      slide.addText(slideData.subtitle || "Slide Subtitle", {
        x: 0.5,
        y: 1.3,
        w: "90%",
        h: 0.5,
        fontSize: 18,
        color: "323130",
      });

      // Add content - could be content or summary
      slide.addText(slideData.content || slideData.summary || "", {
        x: 0.5,
        y: 1.8,
        w: "90%",
        h: 0.8,
        fontSize: 10,
        color: "323130",
      });

      // Determine layout based on whether an image is present
      const hasImage = slideData.graph_image || slideData.pie_chart;
      const imageSource = slideData.graph_image || slideData.pie_chart;
      
      // Add table
      if (slideData.table && slideData.table.length > 0) {
        // If there's an image, position table on the left
        if (hasImage) {
          addTableToSlide(slide, slideData.table, 2.7, 0.5, "45%");
        } else {
          // Otherwise, use full width
          addTableToSlide(slide, slideData.table, 2.7);
        }
      }

      // Add image if it exists (either graph_image or pie_chart)
      if (hasImage) {
        try {
          // Add the base64 image
          slide.addImage({
            data: imageSource!.startsWith('data:') 
              ? imageSource!
              : `data:image/png;base64,${imageSource}`,
            x: "60%",
            y: 2.7,
            w: "35%",
            h: 2.65,
          });
        } catch (error) {
          console.error("Error adding image to slide:", error);
          // Add a placeholder if image fails
          slide.addText("Data Visualization Placeholder", {
            x: "55%",
            y: 2.7,
            w: "40%",
            h: 3,
            fontSize: 14,
            color: "666666",
            align: "center",
            valign: "middle",
          });
        }
      }
    });

    // Save the presentation
    await pres.writeFile({ fileName: "Employee_Departure_Report.pptx" });
    
    console.log("PPTX file generated successfully");
    return Promise.resolve();
  } catch (error) {
    console.error("Error generating PPTX:", error);
    return Promise.reject(error);
  }
}

// Helper function to add a table to a slide
function addTableToSlide(
  slide: pptxgen.Slide, 
  tableData: EmployeeData[], 
  y: number, 
  x: number | string = 0.5, 
  w: string | number = "90%"
) {
  if (!tableData.length) return;

  const tableRows = [];

  // Dynamically pick only the first 4 columns from the first row as header
  const allKeys = Object.keys(tableData[0]);
  const headerKeys = allKeys.slice(0, 4); // Only first 4 keys

  const headerRow = headerKeys.map((key) => ({
    text: key,
    options: { color: "FFFFFF", bold: true, fill: { color: "2b579a" } }
  }));
  tableRows.push(headerRow);

  // Populate data rows
  tableData.forEach((row, idx) => {
    const rowBg = idx % 2 === 1 ? "F5F5F5" : "FFFFFF";
    const dataRow = headerKeys.map((key) => ({
      text: row[key]?.toString() || "",
      options: { fill: { color: rowBg } }
    }));
    tableRows.push(dataRow);
  });

  slide.addTable(tableRows, {
    x: x,
    y: y,
    w: w,
    border: { pt: 1, color: "edebe9" }
  });
}
