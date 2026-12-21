import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, FileText, X, ChevronUp, ChevronDown } from 'lucide-react';
import { formatFileSize } from '../utils/pdfMerger';

export function SortableFileItem({
  id,
  file,
  pageRange,
  index,
  totalFiles,
  onIndexChange,
  onPageRangeChange,
  onRemove,
}) {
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
      <div className="file-item-top">
        <div
          className="file-drag-handle"
          aria-label={`Reorder ${file.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={18} />
        </div>

        <span className="file-index-pill">#{index + 1}</span>

        <div className="file-info">
          <FileText size={20} className="file-icon" />
          <div className="file-details">
            <span className="file-name" title={file.name}>{file.name}</span>
            <span className="file-size">{fileSize}</span>
          </div>
        </div>

        <button
          type="button"
          className="remove-btn"
          onClick={() => onRemove(id)}
          title="Remove file"
          aria-label={`Remove ${file.name}`}
        >
          <X size={16} />
        </button>
      </div>

      <div className="file-item-controls">
        <label className="page-range-field" htmlFor={`pages-${id}`}>
          <span className="control-label">Pages:</span>
          <input
            id={`pages-${id}`}
            type="text"
            className="page-range-input"
            placeholder="All (e.g. 1-3, 5)"
            value={pageRange || ''}
            onChange={(e) => onPageRangeChange(id, e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </label>

        <div className="position-controls">
          <button
            type="button"
            className="nudge-btn"
            onClick={() => onIndexChange(id, index - 1)}
            disabled={index === 0}
            aria-label={`Move ${file.name} up`}
            title="Move up"
          >
            <ChevronUp size={15} />
          </button>
          <button
            type="button"
            className="nudge-btn"
            onClick={() => onIndexChange(id, index + 1)}
            disabled={index >= totalFiles - 1}
            aria-label={`Move ${file.name} down`}
            title="Move down"
          >
            <ChevronDown size={15} />
          </button>

          <div className="file-order-input-container">
            <label className="control-label" htmlFor={`order-${id}`}>Pos:</label>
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
        </div>
      </div>
    </div>
  );
}
