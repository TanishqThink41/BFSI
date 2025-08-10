import React, { useState, useRef, useEffect } from "react";

interface EditableTextProps {
  content: string;
  onChange: (content: string) => void;
  className?: string;
}

const EditableText: React.FC<EditableTextProps> = ({ content, onChange, className = "" }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [text, setText] = useState(content);
  const editableRef = useRef<HTMLDivElement>(null);
  const previousContentRef = useRef(content);

  // Update internal state when content prop changes (only if not editing)
  useEffect(() => {
    if (!isEditing) {
      setText(content);
      previousContentRef.current = content;
    }
  }, [content, isEditing]);

  const handleFocus = () => {
    setIsEditing(true);
    // Save the current content for potential cancellation
    previousContentRef.current = text;
    
    // Set the selection to the end of text
    if (editableRef.current) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editableRef.current);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };

  const handleBlur = () => {
    setIsEditing(false);
    if (editableRef.current) {
      const newContent = editableRef.current.textContent || "";
      setText(newContent);
      onChange(newContent);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Prevent slide navigation with arrow keys when editing
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.stopPropagation();
    }
    
    // Cancel edit on Escape key
    if (e.key === "Escape") {
      setText(previousContentRef.current);
      if (editableRef.current) {
        editableRef.current.textContent = previousContentRef.current;
      }
      (e.target as HTMLElement).blur();
    }
    // Commit changes on Enter key (except for multiline elements)
    else if (e.key === "Enter" && !e.shiftKey) {
      if (className?.includes('text-3xl') || className?.includes('text-xl')) {
        e.preventDefault();
        (e.target as HTMLElement).blur();
      }
    }
  };

  return (
    <div
      ref={editableRef}
      contentEditable={true}
      suppressContentEditableWarning={true}
      className={`outline-none focus:ring-2 focus:ring-msblue/50 focus:ring-opacity-50 ${className}`}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      dangerouslySetInnerHTML={{ __html: text }}
    />
  );
};

export default EditableText;
