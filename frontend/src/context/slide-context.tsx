import React, { createContext, useContext, useState } from "react";
import { SlideData } from "@/lib/Presentation/types";

interface SlideContextProps {
  slides: SlideData[];
  setSlides: React.Dispatch<React.SetStateAction<SlideData[]>>;
  currentSlideIndex: number;
  setCurrentSlideIndex: React.Dispatch<React.SetStateAction<number>>;
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  loadingText: string;
  setLoadingText: React.Dispatch<React.SetStateAction<string>>;
  updateSlideContent: (slideIndex: number, field: string, content: string) => void;
  updateTableCell: (slideIndex: number, rowIndex: number, field: string, content: string) => void;
}

const SlideContext = createContext<SlideContextProps | undefined>(undefined);

export const SlideProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("Loading...");

  // Function to update slide content (title, subtitle, content)
  const updateSlideContent = (slideIndex: number, field: string, content: string) => {
    setSlides(prevSlides => {
      const newSlides = [...prevSlides];
      if (field === "title" || field === "subtitle" || field === "content") {
        newSlides[slideIndex] = {
          ...newSlides[slideIndex],
          [field]: content
        };
      }
      return newSlides;
    });
  };

  // Function to update table cell content
  const updateTableCell = (slideIndex: number, rowIndex: number, field: string, content: string) => {
    setSlides(prevSlides => {
      const newSlides = [...prevSlides];
      if (!newSlides[slideIndex].table) return prevSlides;
      
      const newTable = [...newSlides[slideIndex].table];
      newTable[rowIndex] = {
        ...newTable[rowIndex],
        [field]: content
      };
      
      newSlides[slideIndex] = {
        ...newSlides[slideIndex],
        table: newTable
      };
      
      return newSlides;
    });
  };

  return (
    <SlideContext.Provider
      value={{
        slides,
        setSlides,
        currentSlideIndex,
        setCurrentSlideIndex,
        isLoading,
        setIsLoading,
        loadingText,
        setLoadingText,
        updateSlideContent,
        updateTableCell
      }}
    >
      {children}
    </SlideContext.Provider>
  );
};

export const useSlideContext = () => {
  const context = useContext(SlideContext);
  if (context === undefined) {
    throw new Error("useSlideContext must be used within a SlideProvider");
  }
  return context;
};
