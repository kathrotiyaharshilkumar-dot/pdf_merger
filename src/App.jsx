import { useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Capacitor } from '@capacitor/core';
import {
  Upload,
  Layers,
  Loader2,
  CheckCircle2,
  Share2,
  ArrowUpDown,
  ChevronDown,
  Check,
  X,
} from 'lucide-react';
import { SortableFileItem } from './components/SortableFileItem';
import { mergePdfs, downloadMergedPdf, shareSavedPdf } from './utils/pdfMerger';
import { SORT_ALGORITHMS, sortPdfItems } from './utils/pdfSorter';
import './App.css';

function App() {
  const [files, setFiles] = useState([]);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [lastMerged, setLastMerged] = useState(null);
  const [sortAlgorithm, setSortAlgorithm] = useState(SORT_ALGORITHMS[0].id);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);

  const isNative = Capacitor.isNativePlatform();
  const activeAlgorithm =
    SORT_ALGORITHMS.find((algo) => algo.id === sortAlgorithm) || SORT_ALGORITHMS[0];

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 120,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const processFiles = (newFiles) => {
    const pdfFiles = newFiles.filter(
      (file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length !== newFiles.length) {
      alert('Some files were not PDFs and have been ignored.');
    }

    const totalFilesAfterAdd = files.length + pdfFiles.length;
    if (totalFilesAfterAdd > 300) {
      alert('You can only upload up to 300 PDFs at a time.');
      return;
    }

    const filesWithIds = pdfFiles.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      file,
    }));

    setLastMerged(null);
    setFiles((prev) => [...prev, ...filesWithIds]);
  };

  const handleRemoveFile = (idToRemove) => {
    setFiles((prev) => prev.filter((f) => f.id !== idToRemove));
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active && over && active.id !== over.id) {
      setFiles((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleIndexChange = (id, newIndex) => {
    setFiles((items) => {
      const oldIndex = items.findIndex((item) => item.id === id);
      if (oldIndex === -1 || newIndex < 0 || newIndex >= items.length) return items;
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleSortFiles = (algorithmId = sortAlgorithm) => {
    setFiles((prev) => sortPdfItems(prev, algorithmId));
  };

  const handleSelectSortAlgorithm = (selectedId) => {
    setSortAlgorithm(selectedId);
    handleSortFiles(selectedId);
    setIsSortModalOpen(false);
  };

  const handleMerge = async () => {
    if (files.length === 0) return;

    setIsMerging(true);
    setMergeProgress(0);
    setLastMerged(null);

    try {
      const rawFiles = files.map((f) => f.file);
      const mergedPdfBytes = await mergePdfs(rawFiles, (progress) => {
        setMergeProgress(progress);
      });
      const result = await downloadMergedPdf(mergedPdfBytes, 'merged-document.pdf');
      setLastMerged(result);
    } catch (error) {
      alert('An error occurred while merging: ' + error.message);
    } finally {
      setIsMerging(false);
      setMergeProgress(0);
    }
  };

  const handleShareAgain = async () => {
    if (!lastMerged?.uri) return;
    try {
      await shareSavedPdf(lastMerged.uri, lastMerged.filename);
    } catch (error) {
      console.warn('Share cancelled or failed:', error);
    }
  };

  return (
    <div className="app-container">
      <div className="background-blobs">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
      </div>

      <main className="main-card">
        <header className="header">
          <div className="logo-container">
            <Layers size={32} className="logo-icon" />
            <h1 className="title">MergePDF</h1>
          </div>
          <p className="subtitle">
            {isNative
              ? 'Combine up to 300 PDFs offline, fast and securely on your device.'
              : 'Combine up to 300 PDFs easily and securely in your browser.'}
          </p>
        </header>

        <div
          className="drop-zone"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <div className="drop-zone-content">
            <Upload size={44} className="upload-icon" />
            <p className="drop-text">
              {isNative ? 'Select PDFs from your phone' : 'Drag & drop your PDFs here'}
            </p>
            <p className="drop-subtext">
              {isNative ? 'Reorder, sort, and merge offline' : 'or'}
            </p>
            <label className="browse-btn">
              {isNative ? 'Choose PDF Files' : 'Browse Files'}
              <input
                type="file"
                multiple
                accept="application/pdf,.pdf"
                onChange={handleFileSelect}
                className="file-input-hidden"
              />
            </label>
          </div>
        </div>

        {files.length > 0 && (
          <div className="files-section">
            <div className="files-header">
              <h2>Selected Files ({files.length}/300)</h2>
              <div className="files-actions">
                <div className="sort-control-group">
                  <button
                    type="button"
                    className="sort-picker-trigger"
                    onClick={() => setIsSortModalOpen(true)}
                    aria-label="Choose sorting algorithm"
                    aria-haspopup="dialog"
                    aria-expanded={isSortModalOpen}
                  >
                    <ArrowUpDown size={15} className="sort-select-icon" />
                    <span className="sort-picker-text">
                      {activeAlgorithm.number}. {activeAlgorithm.label}
                    </span>
                    <ChevronDown size={15} className="sort-chevron-icon" />
                  </button>
                  <button
                    type="button"
                    className="action-btn sort-btn"
                    onClick={() => handleSortFiles()}
                  >
                    Apply
                  </button>
                </div>
                <button
                  type="button"
                  className="action-btn clear-btn"
                  onClick={() => {
                    setFiles([]);
                    setLastMerged(null);
                  }}
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="files-list-container">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={files.map((f) => f.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="files-list">
                    {files.map((fileObj, index) => (
                      <SortableFileItem
                        key={fileObj.id}
                        id={fileObj.id}
                        file={fileObj.file}
                        index={index}
                        totalFiles={files.length}
                        onIndexChange={handleIndexChange}
                        onRemove={handleRemoveFile}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>

            <button
              type="button"
              className={`merge-btn ${isMerging ? 'merging' : ''}`}
              onClick={handleMerge}
              disabled={isMerging || files.length < 2}
            >
              {isMerging ? (
                <>
                  <Loader2 className="spinner" size={24} />
                  <span>Merging... {mergeProgress}%</span>
                </>
              ) : (
                <>
                  <Layers size={24} />
                  <span>Merge {files.length} PDFs</span>
                </>
              )}
            </button>

            {lastMerged && (
              <div className="merge-success-banner">
                <div className="merge-success-info">
                  <CheckCircle2 size={20} className="success-icon" />
                  <span>
                    Saved <strong>{lastMerged.filename}</strong> to {lastMerged.location}
                  </span>
                </div>
                {lastMerged.uri && (
                  <button
                    type="button"
                    className="share-again-btn"
                    onClick={handleShareAgain}
                  >
                    <Share2 size={16} />
                    <span>Share / Open</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {isSortModalOpen && (
        <div
          className="sort-modal-backdrop"
          onClick={() => setIsSortModalOpen(false)}
          role="presentation"
        >
          <div
            className="sort-modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Choose Sort Algorithm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sort-modal-handle" />
            <div className="sort-modal-header">
              <div>
                <h3>Sort Algorithms</h3>
                <p>Option 1 keeps your custom website sorting rule</p>
              </div>
              <button
                type="button"
                className="sort-modal-close"
                onClick={() => setIsSortModalOpen(false)}
                aria-label="Close sort options"
              >
                <X size={20} />
              </button>
            </div>

            <div className="sort-modal-list">
              {SORT_ALGORITHMS.map((algo) => {
                const isSelected = algo.id === sortAlgorithm;
                return (
                  <button
                    key={algo.id}
                    type="button"
                    className={`sort-option-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectSortAlgorithm(algo.id)}
                  >
                    <span className="sort-option-badge">{algo.number}</span>
                    <div className="sort-option-content">
                      <span className="sort-option-title">{algo.label}</span>
                      <span className="sort-option-desc">{algo.description}</span>
                    </div>
                    {isSelected && <Check size={18} className="sort-option-check" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
