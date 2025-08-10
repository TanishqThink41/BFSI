import React from "react";
import { useSlideContext } from "../../../context/slide-context";

const SlideNavigator: React.FC = () => {
  const { slides, currentSlideIndex, setCurrentSlideIndex } = useSlideContext();
  
  return (
    <div className="w-48 bg-white border-r border-msborder overflow-y-auto no-scrollbar">
      <div className="p-2">
        <h3 className="text-xs uppercase font-semibold text-gray-500 mb-2">Slides</h3>
        <div className="space-y-2">
          {slides.map((slide, index) => (
            <div 
              key={index}
              className={`slide-thumbnail bg-white border ${index === currentSlideIndex ? 'border-msblue' : 'border-msborder hover:border-msblue'} rounded shadow-sm p-1 cursor-pointer`}
              onClick={() => setCurrentSlideIndex(index)}
            >
              <div className="w-full h-full bg-white flex flex-col items-center justify-center text-xs p-1">
                <div className="font-bold truncate w-full text-center">
                  {index === 0 ? 'Title Slide' : 
                   index === slides.length - 1 ? 'Final Slide' : 
                   `Table Slide ${index}`}
                </div>
                <div className="text-[8px] text-gray-500">#{index + 1}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SlideNavigator;
