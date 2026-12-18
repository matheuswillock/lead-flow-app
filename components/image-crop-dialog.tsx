"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crop, Loader2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/reui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog";
import { Slider } from "@/components/reui/slider";
import {
  calculateCoverDimensions,
  clampCropOffset,
  cropImageToFile,
  type CropOffset,
} from "@/lib/image-crop";

const CROP_VIEWPORT_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.05;

export interface ImageCropDialogProps {
  open: boolean;
  file: File | null;
  title?: string;
  description?: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (croppedFile: File) => Promise<void> | void;
}

export function ImageCropDialog({
  open,
  file,
  title = "Recortar imagem",
  description = "Arraste para ajustar o enquadramento e use o zoom para definir como o avatar será exibido.",
  onOpenChange,
  onConfirm,
}: ImageCropDialogProps) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; offset: CropOffset } | null>(
    null
  );

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState<number>(MIN_ZOOM);
  const [offset, setOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setImageUrl(null);
      setNaturalSize(null);
      setZoom(MIN_ZOOM);
      setOffset({ x: 0, y: 0 });
      setErrorMessage(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setImageUrl(objectUrl);
    setNaturalSize(null);
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
    setErrorMessage(null);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, open]);

  const baseDimensions = useMemo(() => {
    if (!naturalSize) {
      return { width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE };
    }
    return calculateCoverDimensions(naturalSize.width, naturalSize.height, CROP_VIEWPORT_SIZE);
  }, [naturalSize]);

  const clampedOffset = useMemo(
    () => clampCropOffset(offset, baseDimensions, CROP_VIEWPORT_SIZE, zoom),
    [baseDimensions, offset, zoom]
  );

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const safeZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
      setZoom(safeZoom);
      setOffset((prev) => clampCropOffset(prev, baseDimensions, CROP_VIEWPORT_SIZE, safeZoom));
    },
    [baseDimensions]
  );

  const handleReset = useCallback(() => {
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!naturalSize || isProcessing) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
      dragStartRef.current = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        offset: clampedOffset,
      };
    },
    [clampedOffset, isProcessing, naturalSize]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = dragStartRef.current;
      if (!start) return;
      const deltaX = event.clientX - start.pointerX;
      const deltaY = event.clientY - start.pointerY;
      setOffset(
        clampCropOffset(
          { x: start.offset.x + deltaX, y: start.offset.y + deltaY },
          baseDimensions,
          CROP_VIEWPORT_SIZE,
          zoom
        )
      );
    },
    [baseDimensions, zoom]
  );

  const handlePointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handleConfirm = async () => {
    if (!file || !imageRef.current || !naturalSize || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const croppedFile = await cropImageToFile({
        image: imageRef.current,
        fileName: file.name,
        mimeType: file.type,
        viewportSize: CROP_VIEWPORT_SIZE,
        zoom,
        offset: clampedOffset,
      });
      await onConfirm(croppedFile);
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível recortar a imagem.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const renderedWidth = baseDimensions.width * zoom;
  const renderedHeight = baseDimensions.height * zoom;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isProcessing && onOpenChange(nextOpen)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <div
            role="application"
            aria-label="Área de recorte da imagem"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={(event) => {
              event.preventDefault();
              const delta = event.deltaY < 0 ? ZOOM_STEP * 2 : -ZOOM_STEP * 2;
              handleZoomChange(zoom + delta);
            }}
            style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
            className={`relative overflow-hidden rounded-xl border border-border bg-muted select-none touch-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={imageRef}
                src={imageUrl}
                alt="Pré-visualização para recorte"
                draggable={false}
                onLoad={(event) => {
                  const img = event.currentTarget;
                  setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
                }}
                style={{
                  width: renderedWidth,
                  height: renderedHeight,
                  left: (CROP_VIEWPORT_SIZE - renderedWidth) / 2 + clampedOffset.x,
                  top: (CROP_VIEWPORT_SIZE - renderedHeight) / 2 + clampedOffset.y,
                }}
                className="pointer-events-none absolute max-w-none select-none"
              />
            ) : null}

            {/* Máscara circular indicando exatamente o corte final do avatar */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
            />
          </div>

          <div className="flex w-full max-w-[280px] items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isProcessing || zoom <= MIN_ZOOM}
              onClick={() => handleZoomChange(zoom - ZOOM_STEP * 2)}
              aria-label="Diminuir zoom"
            >
              <ZoomOut />
            </Button>
            <Slider
              aria-label="Zoom do recorte"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={ZOOM_STEP}
              value={[zoom]}
              onValueChange={(values) => {
                const next = values[0];
                if (typeof next === "number") handleZoomChange(next);
              }}
              disabled={isProcessing || !naturalSize}
              className="flex-1"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isProcessing || zoom >= MAX_ZOOM}
              onClick={() => handleZoomChange(zoom + ZOOM_STEP * 2)}
              aria-label="Aumentar zoom"
            >
              <ZoomIn />
            </Button>
          </div>

          {errorMessage ? (
            <p className="text-xs text-destructive" role="alert">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={isProcessing || !naturalSize}
          >
            <RotateCcw data-icon="inline-start" />
            Centralizar
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isProcessing}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={isProcessing || !naturalSize}
            >
              {isProcessing ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Crop data-icon="inline-start" />
              )}
              {isProcessing ? "Salvando..." : "Aplicar recorte"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
