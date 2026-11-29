import { useRef, useState, type DragEvent } from 'react';
import { FileUp } from 'lucide-react';
import { ACCEPTED_FILE_TYPES, MAX_FILE_SIZE } from '../../services/uploadService';
import styles from './UploadDropzone.module.scss';

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
}

export function UploadDropzone({ onFile, disabled }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div
      className={`${styles.zone} ${dragging ? styles.dragging : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(e) => {
        // dragleave also fires when crossing into child elements.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className={styles.icon}>
        <FileUp size={28} strokeWidth={1.5} aria-hidden />
      </div>
      <p className={styles.primary}>Drop a PDF or Word file here</p>
      <p className={styles.secondary}>or</p>
      <button
        type="button"
        className={styles.browse}
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
      >
        Choose file
      </button>
      <p className={styles.hint}>PDF or Word (.docx), up to {MAX_FILE_SIZE / 1024 / 1024} MB</p>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          // Allows picking the same file again after an error.
          e.target.value = '';
        }}
      />
    </div>
  );
}
