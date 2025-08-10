import React from "react";
import { SlideData } from "@/lib/Presentation/types";
import EditableText from "@/components/Presentation/ui/editable-text";
import EmployeeTable from "@/components/Presentation/slide/employee-table";
import { useSlideContext } from "../../../context/slide-context";

interface SlideContainerProps {
  slide: SlideData;
  slideIndex: number;
  isActive: boolean;
}

const SlideContainer: React.FC<SlideContainerProps> = ({ slide, slideIndex, isActive }) => {
  const { updateSlideContent } = useSlideContext();

  const handleContentChange = (field: string, content: string) => {
    updateSlideContent(slideIndex, field, content);
  };

  if (!isActive) return null;

  // Unified slide layout that works for both types of data format
  return (
    <div className="slide bg-white shadow-lg rounded-sm border border-gray-300 p-8 mb-4">
      {/* Title */}
      <EditableText
        content={slide.title || "Title"}
        onChange={(content) => handleContentChange("title", content)}
        className="text-3xl font-semibold mb-2 text-msblue"
      />
      
      {/* Subtitle */}
      <EditableText
        content={slide.subtitle || "Subtitle"}
        onChange={(content) => handleContentChange("subtitle", content)}
        className="text-xl text-gray-700 mb-4"
      />
      
      {/* Content - could be content or summary */}
      <EditableText
        content={slide.content || slide.summary || "Content goes here"}
        onChange={(content) => handleContentChange(slide.content !== undefined ? "content" : "summary", content)}
        className="mb-6"
      />
      
      {/* Two-column layout for table and chart (if chart exists) */}
      <div className={`grid grid-cols-1 ${(slide.graph_image || slide.pie_chart) ? 'lg:grid-cols-2' : ''} gap-6`}>
        {/* Table */}
        {slide.table && slide.table.length > 0 && (
          <div>
            <EmployeeTable data={slide.table} slideIndex={slideIndex} />
          </div>
        )}
        
        {/* Image - support both graph_image and pie_chart fields */}
        {(slide.graph_image || slide.pie_chart) && (
          <div className="border border-gray-300 rounded-lg p-4 flex items-center justify-center bg-white h-64">
            <img 
              src={`data:image/png;base64,${slide.graph_image || slide.pie_chart}`} 
              alt="Data Visualization" 
              className="max-w-full max-h-full object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default SlideContainer;
