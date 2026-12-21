import { useState, useRef } from 'react';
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
  Plus,
  Search,
  Sparkles,
  CopyCheck,
  ShieldCheck,
  FileOutput,
  History,
  Trash2,
  Download,
} from 'lucide-react';
import { SortableFileItem } from './components/SortableFileItem';
import {
  mergePdfsWithSummary,
  downloadMergedPdf,
  shareSavedPdf,
  sanitizeOutputFilename,
  formatFileSize,
} from './utils/pdfMerger';
import { SORT_ALGORITHMS, sortPdfItems } from './utils/pdfSorter';
import './App.css';

function App() {
  const [files, setFiles] = useState([]);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [mergeStageText, setMergeStageText] = useState('');
  const [lastMerged, setLastMerged] = useState(null);
  const [mergeHistory, setMergeHistory] = useState([]);
  const [sortAlgorithm, setSortAlgorithm] = useState(SORT_ALGORITHMS[0].id);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const [outputName, setOutputName] = useState('merged-document');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const fileInputRef = useRef(null);
  const isNative = Capacitor.isNativePlatform();
  const activeAlgorithm =
    SORT_ALGORITHMS.find((algo) => algo.id === sortAlgorithm) || SORT_ALGORITHMS[0];

  const totalSizeBytes = files.reduce((sum, item) => sum + (item.file.size || 0), 0);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleEntries = files
    .map((fileObj, index) => ({ fileObj, index }))
    .filter(({ fileObj }) =>
      normalizedQuery ? fileObj.file.name.toLowerCase().includes(normalizedQuery) : true
    );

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
      pageRange: '',
    }));

    setLastMerged(null);
    setStatusNotice('');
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

  const handlePageRangeChange = (id, newRange) => {
    setFiles((items) =>
      items.map((item) => (item.id === id ? { ...item, pageRange: newRange } : item))
    );
  };

  const handleSortFiles = (algorithmId = sortAlgorithm) => {
    setFiles((prev) => sortPdfItems(prev, algorithmId));
    const chosen = SORT_ALGORITHMS.find((algo) => algo.id === algorithmId);
    if (chosen) {
      setStatusNotice(`Sorted with ${chosen.number}. ${chosen.label}`);
    }
  };

  const handleSelectSortAlgorithm = (selectedId) => {
    setSortAlgorithm(selectedId);
    handleSortFiles(selectedId);
    setIsSortModalOpen(false);
  };

  const handleRemoveDuplicates = () => {
    const seen = new Set();
    let removedCount = 0;
    const unique = [];

    for (const item of files) {
      const key = `${item.file.name.toLowerCase()}::${item.file.size}`;
      if (seen.has(key)) {
        removedCount++;
      } else {
        seen.add(key);
        unique.push(item);
      }
    }

    if (removedCount > 0) {
      setFiles(unique);
      setStatusNotice(
        `Removed ${removedCount} duplicate ${removedCount === 1 ? 'file' : 'files'}.`
      );
    } else {
      setStatusNotice('No duplicate PDFs found.');
    }
  };

  const handleMerge = async () => {
    if (files.length === 0) return;

    setIsMerging(true);
    setMergeProgress(0);
    setMergeStageText(`Preparing ${files.length} PDFs...`);
    setLastMerged(null);
    setStatusNotice('');

    try {
      const targetFilename = sanitizeOutputFilename(outputName);
      const { bytes, totalPages, fileCount } = await mergePdfsWithSummary(
        files,
        (progress, current, total) => {
          setMergeProgress(progress);
          setMergeStageText(`Merging PDF ${current} of ${total} (${progress}%)`);
        }
      );

      setMergeStageText('Saving merged PDF...');
      const result = await downloadMergedPdf(bytes, targetFilename);
      const entry = {
        ...result,
        bytes,
        totalPages,
        fileCount,
        sizeBytes: bytes.length,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setLastMerged(entry);
      setMergeHistory((prev) => [entry, ...prev].slice(0, 5));
    } catch (error) {
      alert('An error occurred while merging: ' + error.message);
    } finally {
      setIsMerging(false);
      setMergeProgress(0);
      setMergeStageText('');
    }
  };

  const handleShareOrDownloadEntry = async (entry) => {
    if (!entry) return;
    try {
      if (isNative) {
        await shareSavedPdf(entry.uri, entry.filename, entry.bytes);
      } else if (entry.bytes) {
        await downloadMergedPdf(entry.bytes, entry.filename);
      }
    } catch (error) {
      console.warn('Share or download action failed:', error);
    }
  };

  return (
    <div className="app-container">
      <div className="background-blobs">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
        <div className="blob blob-3"></div>
      </div>

      <main className="main-card">
        <header className="header">
          <div className="brand-row">
            <div className="logo-container">
              <div className="logo-badge">
                <Layers size={24} className="logo-icon" />
              </div>
              <div className="brand-text">
                <h1 className="title">MergePDF</h1>
                <p className="subtitle">
                  {isNative
                    ? 'Merge up to 300 PDFs offline & save directly to Phone Downloads.'
                    : 'Combine up to 300 PDFs fast, privately, and directly in your browser.'}
                </p>
              </div>
            </div>
            <span className="privacy-pill">
              <ShieldCheck size={14} />
              <span>100% Local</span>
            </span>
          </div>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          onChange={handleFileSelect}
          className="file-input-hidden"
        />

        {files.length === 0 ? (
          <div
            className="drop-zone"
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className="drop-zone-content">
              <div className="upload-ring">
                <Upload size={34} className="upload-icon" />
              </div>
              <p className="drop-text">
                {isNative ? 'Tap to select PDFs from your phone' : 'Drag & drop your PDFs here'}
              </p>
              <p className="drop-subtext">
                {isNative
                  ? 'Supports batch selection, custom page ranges & direct Downloads save'
                  : 'or browse up to 300 PDF files from your device'}
              </p>
              <button
                type="button"
                className="browse-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus size={18} />
                <span>{isNative ? 'Choose PDF Files' : 'Browse PDF Files'}</span>
              </button>

              <div className="capability-chips">
                <span className="capability-chip">
                  <Sparkles size={13} /> 9 Sort Algorithms
                </span>
                <span className="capability-chip">
                  <FileOutput size={13} /> Custom Page Ranges
                </span>
                <span className="capability-chip">
                  <Download size={13} /> Direct Downloads
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="files-section"
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className="stats-bento">
              <div className="stat-tile">
                <span className="stat-label">Queue</span>
                <strong className="stat-value">{files.length} / 300</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">Total Size</span>
                <strong className="stat-value">{formatFileSize(totalSizeBytes)}</strong>
              </div>
              <button
                type="button"
                className="stat-tile stat-tile-interactive"
                onClick={() => setIsSortModalOpen(true)}
                aria-label="Choose sorting algorithm"
                aria-haspopup="dialog"
                aria-expanded={isSortModalOpen}
              >
                <span className="stat-label">
                  Sort Mode <ChevronDown size={12} />
                </span>
                <strong className="stat-value stat-value-accent">
                  {activeAlgorithm.number}. {activeAlgorithm.label}
                </strong>
              </button>
            </div>

            <div className="queue-toolbar">
              <div className="search-box">
                <Search size={15} className="search-icon" />
                <input
                  type="text"
                  className="search-input"
                  placeholder="Filter queue by filename..."
                  aria-label="Filter files"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="toolbar-buttons">
                <button
                  type="button"
                  className="tool-btn tool-btn-add"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus size={15} />
                  <span>Add PDFs</span>
                </button>
                <button
                  type="button"
                  className="tool-btn tool-btn-sort"
                  onClick={() => handleSortFiles()}
                >
                  <ArrowUpDown size={15} />
                  <span>Apply Sort</span>
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={handleRemoveDuplicates}
                >
                  <CopyCheck size={15} />
                  <span>Dedupe</span>
                </button>
                <button
                  type="button"
                  className="tool-btn tool-btn-danger"
                  onClick={() => {
                    setFiles([]);
                    setLastMerged(null);
                    setSearchQuery('');
                    setStatusNotice('');
                  }}
                >
                  <Trash2 size={15} />
                  <span>Clear All</span>
                </button>
              </div>
            </div>

            {statusNotice && (
              <div className="status-notice" role="status">
                <span>{statusNotice}</span>
              </div>
            )}

            <div className="files-list-container">
              {visibleEntries.length === 0 ? (
                <div className="empty-filter-state">
                  No PDFs match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={visibleEntries.map(({ fileObj }) => fileObj.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="files-list">
                      {visibleEntries.map(({ fileObj, index }) => (
                        <SortableFileItem
                          key={fileObj.id}
                          id={fileObj.id}
                          file={fileObj.file}
                          pageRange={fileObj.pageRange}
                          index={index}
                          totalFiles={files.length}
                          onIndexChange={handleIndexChange}
                          onPageRangeChange={handlePageRangeChange}
                          onRemove={handleRemoveFile}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>

            <div className="output-dock">
              <div className="output-name-group">
                <label className="output-name-label" htmlFor="output-filename">
                  Output File
                </label>
                <div className="output-name-input-wrap">
                  <input
                    id="output-filename"
                    type="text"
                    className="output-name-input"
                    value={outputName}
                    onChange={(e) => setOutputName(e.target.value)}
                    placeholder="merged-document"
                  />
                  <span className="output-ext-badge">.pdf</span>
                </div>
              </div>

              {isMerging && (
                <div className="progress-track-wrap" aria-live="polite">
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${mergeProgress}%` }}
                    />
                  </div>
                  <span className="progress-caption">{mergeStageText}</span>
                </div>
              )}

              <button
                type="button"
                className={`merge-btn ${isMerging ? 'merging' : ''}`}
                onClick={handleMerge}
                disabled={isMerging || files.length < 2}
              >
                {isMerging ? (
                  <>
                    <Loader2 className="spinner" size={22} />
                    <span>Merging... {mergeProgress}%</span>
                  </>
                ) : (
                  <>
                    <Layers size={22} />
                    <span>Merge {files.length} PDFs</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {lastMerged && (
          <div className="merge-success-banner">
            <div className="merge-success-info">
              <CheckCircle2 size={22} className="success-icon" />
              <div>
                <div className="success-title">
                  Saved <strong>{lastMerged.filename}</strong> to {lastMerged.location}
                </div>
                <div className="success-meta">
                  {lastMerged.fileCount} PDFs &bull; {lastMerged.totalPages} pages &bull;{' '}
                  {formatFileSize(lastMerged.sizeBytes)}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="share-again-btn"
              onClick={() => handleShareOrDownloadEntry(lastMerged)}
            >
              {isNative ? <Share2 size={16} /> : <Download size={16} />}
              <span>{isNative ? 'Share / Open' : 'Download Again'}</span>
            </button>
          </div>
        )}

        {mergeHistory.length > 0 && (
          <section className="history-card" aria-label="Recent merges">
            <div className="history-header">
              <History size={16} />
              <h3>Recent Merges (This Session)</h3>
            </div>
            <div className="history-list">
              {mergeHistory.map((item, idx) => (
                <div key={`${item.filename}-${idx}`} className="history-row">
                  <div className="history-row-info">
                    <span className="history-name">{item.filename}</span>
                    <span className="history-meta">
                      {item.createdAt} &bull; {item.totalPages} pages &bull;{' '}
                      {formatFileSize(item.sizeBytes)} &bull; {item.location}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="history-action-btn"
                    onClick={() => handleShareOrDownloadEntry(item)}
                  >
                    {isNative ? <Share2 size={14} /> : <Download size={14} />}
                    <span>{isNative ? 'Open' : 'Save'}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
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
                <p>Option 1 preserves your custom website sorting rule</p>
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
