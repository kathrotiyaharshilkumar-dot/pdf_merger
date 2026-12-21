import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, FileText, X } from 'lucide-react';

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function SortableFileItem({ id, file, index, totalFiles, onIndexChange, onRemove }) {
  const [editingPos, setEditingPos] = useState(null);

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

  const fileSize = formatFileSize(file.size);

  const handlePosChange = (e) => {
    const raw = e.target.value;
    setEditingPos(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= totalFiles) {
      onIndexChange(id, parsed - 1);
    }
  };

  const handlePosBlur = () => {
    if (editingPos !== null) {
      const parsed = parseInt(editingPos, 10);
      if (!Number.isNaN(parsed)) {
        const clamped = Math.max(1, Math.min(totalFiles, parsed));
        onIndexChange(id, clamped - 1);
      }
      setEditingPos(null);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`file-item ${isDragging ? 'is-dragging' : ''}`}
    >
      <div className="file-item-main">
        <div
          className="file-drag-handle"
          aria-label={`Reorder ${file.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={20} className="drag-grip-icon" />
        </div>

        <div className="file-info">
          <FileText size={22} className="file-icon" />
          <div className="file-details">
            <span className="file-name" title={file.name}>{file.name}</span>
            <span className="file-size">{fileSize}</span>
          </div>
        </div>
      </div>

      <div className="file-item-actions">
        <div className="file-order-input-container">
          <label className="order-label" htmlFor={`order-${id}`}>Pos:</label>
          <input
            id={`order-${id}`}
            type="number"
            inputMode="numeric"
            className="order-input"
            min="1"
            max={totalFiles}
            value={editingPos !== null ? editingPos : String(index + 1)}
            onFocus={() => setEditingPos(String(index + 1))}
            onChange={handlePosChange}
            onBlur={handlePosBlur}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>

        <button
          type="button"
          className="remove-btn"
          onClick={() => onRemove(id)}
          title="Remove file"
          aria-label={`Remove ${file.name}`}
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
