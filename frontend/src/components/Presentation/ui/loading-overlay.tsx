import React from "react";
import { useSlideContext } from "../../../context/slide-context";

const LoadingOverlay: React.FC = () => {
  const { loadingText } = useSlideContext();

  return (
    <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-lg shadow-lg flex flex-col items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-msblue"></div>
        <p className="mt-4 text-lg font-semibold">{loadingText}</p>
      </div>
    </div>
  );
};

export default LoadingOverlay;
