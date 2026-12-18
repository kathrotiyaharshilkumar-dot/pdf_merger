# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

# MergePDF

MergePDF is a lightweight, client-side web application for combining multiple PDF documents directly in your browser—no backend or file uploads required. Built with React, Vite, and `pdf-lib`, all processing happens locally on your device.

## Features
- **Batch Upload:** Drag and drop or browse to add up to 300 PDF files at once (non-PDF files are automatically ignored).
- **Flexible Reordering:** Arrange your files via drag-and-drop (`@dnd-kit`), by typing a position number directly, or by clicking **Sort Numerically**.
- **Queue Management:** View file sizes in MB, remove individual PDFs, or clear all selected files at once.
- **Live Progress & Download:** Track merge progress in real time and automatically download the output as `merged-document.pdf`, with error alerts for corrupted or encrypted files.

## Tech Stack
- **Frontend:** React 19, Vite
- **PDF Processing:** `pdf-lib`
- **Drag & Drop:** `@dnd-kit/core`, `@dnd-kit/sortable`
- **Icons:** `lucide-react`

## Getting Started
```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```