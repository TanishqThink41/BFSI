import React from "react";
import { useSlideContext } from "../../../context/slide-context";
import { generatePPTX } from "@/lib/Presentation/pptx-export";
import { Button } from "@/components/Presentation/ui/button";

const SlideToolbar: React.FC = () => {
  const { slides, setIsLoading, setLoadingText } = useSlideContext();

  const handleDownload = async () => {
    if (slides.length === 0) {
      alert("No slides to export. Please add some content first.");
      return;
    }
    
    setIsLoading(true);
    setLoadingText("Generating PPTX file...");
    
    try {
      // Simulate processing time
      await new Promise(resolve => setTimeout(resolve, 1000));
      setLoadingText("Downloading presentation...");
      
      // Generate PPTX file
      await generatePPTX(slides);
      
      // Simulate download completion
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      console.error("Failed to generate PPTX:", error);
      alert("Failed to generate PPTX file. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button 
      onClick={handleDownload} 
      className="flex items-center space-x-1 bg-blue-800 text-blue-100 hover:bg-opacity-90"
    >
      Download PPTX
    </Button>
  );
};

export default SlideToolbar;
