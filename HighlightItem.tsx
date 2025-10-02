import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface HighlightItemProps {
  highlight: string | { type: 'text' | 'image'; content: string; name?: string };
  onRemove?: () => void;
  onRename?: (newName: string) => void;
  canEdit?: boolean;
}

export const HighlightItem = ({ highlight, onRemove, canEdit, onRename }: HighlightItemProps) => {
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const initialName = typeof highlight === 'object' && 'name' in highlight && highlight.name ? highlight.name : '';
  const [nameValue, setNameValue] = useState<string>(initialName);
  
  // Handle both old string format and new object format
  const isImage = typeof highlight === 'object' && highlight.type === 'image';
  const content = typeof highlight === 'string' ? highlight : highlight.content;
  const name = typeof highlight === 'object' && 'name' in highlight ? highlight.name : undefined;

  if (isImage) {
    return (
      <>
        <div className="flex flex-col items-center">
          <button
            onClick={() => setImageDialogOpen(true)}
            className="relative group hover-scale"
            aria-label={name ? `Open highlight ${name}` : 'Open highlight'}
          >
            <img
              src={content}
              alt={name ? `Highlight: ${name}` : 'Highlight image'}
              className="h-16 w-16 object-cover rounded-full border border-accent hover:opacity-80 transition-opacity"
            />
            {canEdit && onRemove && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove();
                }}
                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full h-5 w-5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Remove highlight"
              >
                ×
              </button>
            )}
          </button>
          {name && <span className="mt-1 text-xs text-muted-foreground line-clamp-1">{name}</span>}
        </div>
        <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
          <DialogContent className="max-w-md sm:max-w-lg bg-card/95 backdrop-blur border border-border rounded-2xl p-0 overflow-hidden">
            <DialogHeader className="p-4 pb-2">
              <DialogTitle className="text-sm">{name || 'Highlight'}</DialogTitle>
            </DialogHeader>
            <div className="p-4 pt-2">
              <img src={content} alt={name ? `Highlight: ${name}` : 'Highlight image'} className="w-full h-auto rounded-xl" />
              {canEdit && (
                <div className="mt-3">
                  <Input
                    value={nameValue}
                    onChange={(e) => setNameValue(e.target.value)}
                    onBlur={() => onRename?.(nameValue)}
                    placeholder="Name this highlight"
                  />
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <span className="bg-accent/50 text-accent-foreground px-3 py-1 rounded-full text-xs border border-accent flex items-center gap-1">
      {content}
      {canEdit && onRemove && (
        <button
          onClick={onRemove}
          className="hover:text-destructive ml-1"
        >
          ×
        </button>
      )}
    </span>
  );
};
