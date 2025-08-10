import React from "react";
import { useSlideContext } from "../../../context/slide-context";
import SlideContainer from "@/components/Presentation/slide/slide-container";

const SlideEditor: React.FC = () => {
  const { slides, currentSlideIndex, setCurrentSlideIndex } = useSlideContext();
  
  const goToPreviousSlide = () => {
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex(currentSlideIndex - 1);
    }
  };

  const goToNextSlide = () => {
    if (currentSlideIndex < slides.length - 1) {
      setCurrentSlideIndex(currentSlideIndex + 1);
    }
  };

  // Keyboard navigation removed as requested

  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-gray-100 overflow-y-auto p-4 relative">
      {/* Slide container */}
      <div className="slide-container w-full max-w-4xl">
        {slides.map((slide, index) => (
          <SlideContainer 
            key={index}
            slide={slide}
            slideIndex={index}
            isActive={index === currentSlideIndex}
          />
        ))}
      </div>

      {/* Slide navigation controls */}
      <div className="absolute bottom-4 right-4 flex space-x-2">
        <button 
          onClick={goToPreviousSlide}
          disabled={currentSlideIndex === 0}
          className={`px-4 py-2 bg-gray-200 rounded hover:bg-gray-300 flex items-center ${currentSlideIndex === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <span>Previous</span>
        </button>
        <button 
          onClick={goToNextSlide}
          disabled={currentSlideIndex === slides.length - 1}
          className={`px-4 py-2 bg-msblue text-white rounded hover:bg-opacity-90 flex items-center ${currentSlideIndex === slides.length - 1 ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <span>Next</span>
        </button>
      </div>
    </div>
  );
};

export default SlideEditor;
