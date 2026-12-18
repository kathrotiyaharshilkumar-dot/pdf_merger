import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, File, X } from 'lucide-react';

export function SortableFileItem({ id, file, index, onIndexChange, onRemove }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const fileSize = (file.size / 1024 / 1024).toFixed(2); // Size in MB

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`file-item ${isDragging ? 'is-dragging' : ''}`}
    >
      <div className="file-drag-handle" {...attributes} {...listeners}>
        <GripVertical size={20} className="text-gray-400" />
      </div>
      
      <div className="file-info">
        <File size={24} className="file-icon" />
        <div className="file-details">
          <span className="file-name" title={file.name}>{file.name}</span>
          <span className="file-size">{fileSize} MB</span>
        </div>
      </div>

      <div className="file-order-input-container">
        <label className="order-label" htmlFor={`order-${id}`}>Pos:</label>
        <input 
          id={`order-${id}`}
          type="number" 
          className="order-input"
          min="1"
          value={index + 1}
          onChange={(e) => {
            const newPos = parseInt(e.target.value, 10);
            if (!isNaN(newPos)) {
              onIndexChange(id, newPos - 1);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>

      <button 
        className="remove-btn" 
        onClick={() => onRemove(id)}
        title="Remove file"
      >
        <X size={18} />
      </button>
    </div>
  );
}
