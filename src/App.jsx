import React, { useState, useCallback } from 'react';
import { 
  DndContext, 
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Upload, Layers, Loader2 } from 'lucide-react';
import { SortableFileItem } from './components/SortableFileItem';
import { mergePdfs, downloadMergedPdf } from './utils/pdfMerger';
import './App.css';

function App() {
  const [files, setFiles] = useState([]);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  }, [files]);

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(Array.from(e.target.files));
    }
  };

  const processFiles = (newFiles) => {
    const pdfFiles = newFiles.filter(file => file.type === 'application/pdf');
    
    if (pdfFiles.length !== newFiles.length) {
      alert("Some files were not PDFs and have been ignored.");
    }

    const totalFilesAfterAdd = files.length + pdfFiles.length;
    if (totalFilesAfterAdd > 300) {
      alert("You can only upload up to 300 PDFs at a time.");
      return;
    }

    const filesWithIds = pdfFiles.map(file => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      file,
    }));

    setFiles(prev => [...prev, ...filesWithIds]);
  };

  const handleRemoveFile = (idToRemove) => {
    setFiles(prev => prev.filter(f => f.id !== idToRemove));
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active && over && active.id !== over.id) {
      setFiles((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleIndexChange = (id, newIndex) => {
    setFiles((items) => {
      const oldIndex = items.findIndex(item => item.id === id);
      if (oldIndex === -1 || newIndex < 0 || newIndex >= items.length) return items;
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleSortNumerically = () => {
    setFiles(prev => {
      return [...prev].sort((a, b) => {
        const getNum = (name) => {
          const match = name.match(/\d+/);
          return match ? parseInt(match[0], 10) : Infinity;
        };
        const numA = getNum(a.file.name);
        const numB = getNum(b.file.name);
        
        if (numA !== numB) {
          return numA - numB;
        }
        return a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' });
      });
    });
  };

  const handleMerge = async () => {
    if (files.length === 0) return;
    
    setIsMerging(true);
    setMergeProgress(0);

    try {
      const rawFiles = files.map(f => f.file);
      const mergedPdfBytes = await mergePdfs(rawFiles, (progress) => {
        setMergeProgress(progress);
      });
      downloadMergedPdf(mergedPdfBytes, 'merged-document.pdf');
    } catch (error) {
      alert("An error occurred while merging: " + error.message);
    } finally {
      setIsMerging(false);
      setMergeProgress(0);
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
          <p className="subtitle">Combine up to 300 PDFs easily and securely in your browser.</p>
        </header>

        <div 
          className="drop-zone"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <div className="drop-zone-content">
            <Upload size={48} className="upload-icon" />
            <p className="drop-text">Drag & drop your PDFs here</p>
            <p className="drop-subtext">or</p>
            <label className="browse-btn">
              Browse Files
              <input 
                type="file" 
                multiple 
                accept="application/pdf"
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
              <div className="files-actions" style={{ display: 'flex', gap: '1rem' }}>
                <button className="action-btn sort-btn" onClick={handleSortNumerically}>Sort Numerically</button>
                <button className="action-btn clear-btn" onClick={() => setFiles([])}>Clear All</button>
              </div>
            </div>
            
            <div className="files-list-container">
              <DndContext 
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext 
                  items={files.map(f => f.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="files-list">
                    {files.map((fileObj, index) => (
                      <SortableFileItem 
                        key={fileObj.id} 
                        id={fileObj.id} 
                        file={fileObj.file}
                        index={index}
                        onIndexChange={handleIndexChange}
                        onRemove={handleRemoveFile}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>

            <button 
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
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
