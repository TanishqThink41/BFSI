import React from "react";
import { useSlideContext } from "../../../context/slide-context";
import EditableText from "@/components/Presentation/ui/editable-text";
import { EmployeeData } from "@/lib/Presentation/types";

interface EmployeeTableProps {
  data: EmployeeData[];
  slideIndex: number;
}

const stripPrefix = (key: string): string => {
  return key.replace(/^.*__/, "").replace(/^.*?_/, "");
};

const EmployeeTable: React.FC<EmployeeTableProps> = ({ data, slideIndex }) => {
  const { updateTableCell } = useSlideContext();

  const handleCellChange = (rowIndex: number, field: string, content: string) => {
    updateTableCell(slideIndex, rowIndex, field, content);
  };

  if (data.length === 0) return null;

  // Get all unique field keys from the first row
  const allKeys = Object.keys(data[0]);

  // Dynamically separate "Employee Number" (special) from the rest
  const displayKeys = allKeys.filter((key) => stripPrefix(key) !== "Employee Number");
  const employeeNumberKey = allKeys.find((key) => stripPrefix(key) === "Employee Number");

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse border border-msborder">
        <thead>
          <tr className="bg-msblue text-white">
            
            {displayKeys.map((key) => (
              <th key={key} className="border border-msborder px-4 py-2 text-left">
                {stripPrefix(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((employee, index) => (
            <tr key={index} className={`${index % 2 === 1 ? "bg-gray-50" : ""} hover:bg-msbg`}>
              {/* Dynamic Cells */}
              {displayKeys.map((key) => (
                <td key={key} className="border border-msborder px-4 py-2">
                  <EditableText
                    content={employee[key]?.toString() ?? ""}
                    onChange={(content) => handleCellChange(index, key, content)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default EmployeeTable;
