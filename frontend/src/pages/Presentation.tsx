import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import SlideNavigator from "@/components/Presentation/slide/slide-navigator";
import SlideToolbar from "@/components/Presentation/slide/slide-toolbar";
import SlideEditor from "@/components/Presentation/slide/slide-editor";
import LoadingOverlay from "@/components/Presentation/ui/loading-overlay";
import { useSlideContext } from "../context/slide-context";
import { SlideData } from "@/lib/Presentation/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/Presentation/ui/dialog";
import { Button } from "@/components/Presentation/ui/button";
import { Textarea } from "@/components/Presentation/ui/textarea";
import { set } from "date-fns";

export default function PresentationPage() {
  const { 
    slides, 
    isLoading, 
    setIsLoading, 
    setSlides, 
    currentSlideIndex,
    setCurrentSlideIndex 
  } = useSlideContext();
  
  const [initialLoading, setInitialLoading] = useState(true);
  const [jsonInput, setJsonInput] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonDialogOpen, setJsonDialogOpen] = useState(false);
  const [pptData, setPptData] = useState<any>(null);

  // Default slide template
  const defaultSlide: SlideData = {
    title: "New Slide",
    subtitle: "",
    content: "Add your content here",
    table: []
  };


  useEffect(() => {
    const stored = localStorage.getItem("pptData");
  
    if (stored) {
      const parsedData = JSON.parse(stored);
  
      const cleanedSlides = parsedData.map((slide: any) => {
        if (slide.table && Array.isArray(slide.table)) {
          slide.table = slide.table.map((row: any) => {
            const entries = Object.entries(row);
            const firstFour = entries.slice(0, 4); // take only the first 4 key-value pairs
  
            const normalizedRow: Record<string, any> = {};
            firstFour.forEach(([key, value]) => {
              const normalizedKey = key.replace(/^.*__/, ""); // remove prefix if needed
              normalizedRow[normalizedKey] = value;
            });
  
            return normalizedRow;
          });
        }
  
        return slide;
      });
  
      setSlides(cleanedSlides);
  
      console.log("Loaded and trimmed presentation data from localStorage:", cleanedSlides);
  
      setTimeout(() => {
        setInitialLoading(false);
      }, 1000);
  
      localStorage.removeItem("pptData");
    }
  }, []);
  
  

  const handleAddSlide = () => {
    setSlides([...slides, { ...defaultSlide }]);
  };

  const handleDeleteSlide = () => {
    if (slides.length <= 1) return; // Don't delete the last slide
    
    const newSlides = slides.filter((_, index) => index !== currentSlideIndex);
    setSlides(newSlides);
    
    // Adjust current slide index if necessary
    if (currentSlideIndex >= newSlides.length) {
      setCurrentSlideIndex(newSlides.length - 1);
    }
  };
  
  // const handleImportJson = (data? : string) => {
  //   try {
  //     setJsonError(null);
  //     const rawData = data || jsonInput
  //     const parsedData = JSON.parse(rawData);
      
  //     // Validate that the imported data is an array of slides
  //     if (!Array.isArray(parsedData)) {
  //       throw new Error("Imported data must be an array of slides");
  //     }
      
  //     // Check if the structure matches our SlideData type
  //     parsedData.forEach((slide) => {
  //       if (slide.table && Array.isArray(slide.table)) {
  //         slide.table = slide.table.map((row: any) => {
  //           return {
  //             // If "Employee ID" or "Employee Number" is found, rename to "Employee Number"
  //             "Employee Number": row["Employee ID"] ?? row["Employee Number"] ?? "",
    
  //             // Similarly, rename "Sheet1__Employee Name" or fallback to "Employee Name"
  //             "Employee Name": row["Sheet1__Employee Name"] ?? row["Employee Name"] ?? "",
    
  //             // ...and so on for any other keys that need to be consistent
  //             "Date of Birth": row["Sheet1__Date of Birth"] ?? row["Date of Birth"] ?? "",
  //             "Date of Departure": row["Sheet1__Date of Departure"] ?? row["Date of Departure"] ?? "",
  //             // Add additional mappings as needed
  //           };
  //         });
  //       }
  //     });
      
  //     // Set the slides
  //     setSlides(parsedData);
  //     setJsonDialogOpen(false);
  //     setJsonInput("");
  //   } catch (error) {
  //     console.error("Error parsing JSON data:", error);
  //     setJsonError((error as Error).message);
  //   }
  // };

  if (initialLoading) {
    return (
      <div className="fixed inset-0 bg-white flex items-center justify-center z-50">
        <div className="flex flex-col items-center">
          <div className="animate-pulse flex space-x-2">
            <div className="h-3 w-3 bg-msgreen rounded-full"></div>
            <div className="h-3 w-3 bg-msblue rounded-full"></div>
            <div className="h-3 w-3 bg-msorange rounded-full"></div>
          </div>
          <p className="mt-6 text-xl font-semibold text-msblue">Loading Presentation...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-msbg text-mstext overflow-hidden h-screen flex flex-col">
      {/* Main Toolbar */}
      <header className="border-b border-msborder flex items-center justify-between px-2 py-1 shadow-sm bg-[#4760ed]">
        <div className="flex items-center">
          <h1 className="font-segoe text-xl font-semibold text-white">Presentation</h1>
        </div>
        
        <div className="flex items-center space-x-2">
          {/* <Dialog open={jsonDialogOpen} onOpenChange={setJsonDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="flex items-center">
                Import JSON
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Import Presentation Data</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col space-y-4 py-4">
                <Textarea
                  placeholder="Paste your JSON data here..."
                  className="min-h-[200px]"
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                />
                {jsonError && (
                  <div className="text-red-500 text-sm">{jsonError}</div>
                )}
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    onClick={async () => {
                      try {
                        // Use the API endpoint instead of static file to get the latest sample data
                        const response = await fetch("/api/presentation-data");
                        const data = await response.json();
                        setJsonInput(JSON.stringify(data, null, 2));
                      } catch (error) {
                        console.error("Error loading sample:", error);
                        setJsonError("Failed to load sample data");
                      }
                    }}
                  >
                    Load Sample
                  </Button>
                  <Button onClick={handleImportJson}>Import Data</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog> */}
          
          <SlideToolbar />
        </div>
      </header>

      {/* Editor Toolbar */}
      <div className="bg-white border-b border-msborder p-1 flex space-x-2">
        <div className="flex space-x-1 px-2 border-l border-msborder">
          <button 
            className="p-1 rounded hover:bg-msbg" 
            title="Add Slide"
            onClick={handleAddSlide}
          >
            <span className="material-icons">Add</span>
          </button>
          <button 
            className="p-1 rounded hover:bg-msbg" 
            title="Delete Slide"
            onClick={handleDeleteSlide}
          >
            <span className="material-icons">Delete</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        <SlideNavigator />
        <SlideEditor />
      </div>

      {/* Status Bar */}
      <footer className="bg-white border-t border-msborder py-1 px-4 text-xs text-gray-500 flex justify-between">
        <div>Slide {currentSlideIndex + 1} of {slides.length}</div>
        <div>Ready</div>
      </footer>

      {/* Loading Overlay */}
      {isLoading && <LoadingOverlay />}
    </div>
  );
}
