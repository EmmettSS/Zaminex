import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { cx } from "../../../shared/lib/utils";
import { Page, Role, Property, PropertyFile, FollowUp, ConsultantItem, BadgeV } from "../../../shared/lib/types";
import { fmtShort, toPersianType, toPersianDeal, toPersianPropertyStatus, toPersianTaskStatus, toPersianTaskType, toPersianPriority, toPersianChannel, propertyStatusToUI, toPersianFollowupType } from "../../../shared/lib/utils";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Input } from "../../../shared/components/ui/Input";
import { Card } from "../../../shared/components/ui/Card";
import { SelectField } from "../../../shared/components/ui/SelectField";
import { ProfileAvatar } from "../../../shared/components/ui/ProfileAvatar";
import { KpiCard } from "../../../shared/components/ui/KpiCard";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { ConfirmModal } from "../../../shared/components/ConfirmModal";
import { ActionMenu } from "../../../shared/components/ActionMenu";
import { Pagination } from "../../../shared/components/Pagination";
import { BulkActionBar } from "../../../shared/components/BulkActionBar";
import { PropertyCombobox } from "../../../shared/components/ui/PropertyCombobox";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { DistrictCombobox } from "../../../shared/components/ui/DistrictCombobox";
import { apiFetch, readJson, apiErrorMessage, getCsrfToken } from "../../../shared/lib/apiClient";
import { toast } from "../../../shared/lib/utils";
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Legend, RadarChart, Radar, PolarGrid, PolarAngleAxis } from "recharts";
import { Building2, FileText, CheckSquare, BellRing, Users, Activity, Settings, Plus, RefreshCw, Eye, Edit2, Trash2, Archive, Clock, MapPin, Check, X, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, SlidersHorizontal, ArrowUpRight, LayoutGrid, List, Download, Search, MoreVertical, Phone, Mail, Calendar, TrendingUp, Star, Shield, Lock, Key, Send, Loader2, AlertTriangle, Info, XCircle, CheckCircle2, TriangleAlert, Columns, MessageSquare, Sparkles, GripVertical, Building, History, Flame, Image, Zap, LayoutDashboard, Command, Filter, Award, BarChart3, Layers, Upload } from "lucide-react";

const MAX_PROPERTY_IMAGES = 30;
const MAX_PROPERTY_IMAGE_SIZE = 5 * 1024 * 1024;
const PROPERTY_IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp)$/i;

function GalleryTab({
  propertyId,
  gallery,
  setGallery,
  onDeleteImage,
  onUploadImages,
  onReorderImages,
  readOnly = false,
}: {
  propertyId: string;
  gallery: any[];
  setGallery: React.Dispatch<React.SetStateAction<any[]>>;
  onDeleteImage?: (propertyId: string, imageId: string) => Promise<void>;
  onUploadImages?: (propertyId: string, files: File[]) => Promise<any>;
  onReorderImages?: (propertyId: string, order: { id: string | number; sort_order: number }[]) => Promise<void>;
  readOnly?: boolean;
}) {
  const [videos, setVideos] = useState<Array<{id: number; url: string}>>([]);
  const [videoError, setVideoError] = useState("");
  const [videoRevision, setVideoRevision] = useState(0);
  const [deleteVideoId, setDeleteVideoId] = useState<number | null>(null);
  const videoKeys = useRef(new Map<string, string>());
  useEffect(() => {
    const controller = new AbortController();
    setVideos([]); setVideoError("");
    apiFetch(`/properties/api/properties/${propertyId}/`, {signal: controller.signal}, getCsrfToken()).then(async response => {
      const data = await readJson(response);
      if (!response.ok) throw new Error("دریافت ویدئوهای ملک انجام نشد.");
      if (!controller.signal.aborted) setVideos(Array.isArray(data?.videos) ? data.videos : []);
    }).catch(err => {if (!controller.signal.aborted) setVideoError(err instanceof Error ? err.message : "دریافت ویدئوها انجام نشد.");});
    return () => controller.abort();
  }, [propertyId, videoRevision]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [confirmDeleteImg, setConfirmDeleteImg] = useState<any | null>(null);

  const handleDelete = async (img: any) => {
    const imgId = String(img.id);
    if (!imgId || !onDeleteImage) return;
    setDeletingId(imgId);
    try {
      await onDeleteImage(propertyId, imgId);
      setGallery((g) => g.filter((x) => String(x.id) !== imgId));
      toast({ type: "success", message: "تصویر با موفقیت حذف شد." });
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطا در حذف تصویر" });
    } finally {
      setDeletingId(null);
      setConfirmDeleteImg(null);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (readOnly || uploading || !selectedFiles.length) return;
    const videoFiles = selectedFiles.filter(file => file.type.startsWith("video/") || /\.(mp4|webm|mov|avi|mkv)$/i.test(file.name));
    const files = selectedFiles.filter(file => !videoFiles.includes(file));
    if (files.length && !onUploadImages) return;
    if (videos.length + videoFiles.length > 3 || videoFiles.some(file => !/\.(mp4|webm)$/i.test(file.name) || !file.size || file.size > 50 * 1024 * 1024)) {
      toast({type: "error", message: "حداکثر سه ویدئوی MP4 یا WebM؛ هر فایل حداکثر ۵۰ مگابایت."});
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (gallery.length + files.length > MAX_PROPERTY_IMAGES) {
      toast({ type: "error", message: `حداکثر ${MAX_PROPERTY_IMAGES.toLocaleString("fa-IR")} تصویر برای هر ملک مجاز است.` });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    const invalidType = files.some((file) => !PROPERTY_IMAGE_EXTENSION_PATTERN.test(file.name));
    const tooLarge = files.some((file) => file.size > MAX_PROPERTY_IMAGE_SIZE);
    if (invalidType || tooLarge) {
      toast({ type: "error", message: invalidType ? "فقط تصویرهای JPG، PNG و WebP مجاز هستند." : "حجم هر تصویر نباید بیشتر از ۵ مگابایت باشد." });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setUploading(true);
    try {
      const result = files.length ? await onUploadImages!(propertyId, files) : null;
      if (result?.data) {
        const newImages = Array.isArray(result.data) ? result.data : [result.data];
        setGallery((g) => [...g, ...newImages]);
      }
      for (const file of videoFiles) {
        const body = new FormData(); body.append("videos", file);
        const identity = `${file.name}:${file.size}:${file.lastModified}`;
        if (!videoKeys.current.has(identity)) videoKeys.current.set(identity, crypto.randomUUID());
        const response = await apiFetch(`/properties/api/properties/${propertyId}/videos/`, {method: "POST", body, headers: {"Idempotency-Key": videoKeys.current.get(identity)!}}, getCsrfToken());
        const data = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(data, "بارگذاری ویدئو انجام نشد."));
        setVideos(previous => [...previous.filter(video => !data.some((item: {id: number}) => item.id === video.id)), ...data]);
      }
      toast({ type: "success", message: "عکس و ویدئوهای انتخابی بارگذاری شدند." });
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطا در آپلود تصاویر" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDragStart = (e: React.DragEvent, idx: number) => {
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverIdx(idx);
  };

  const handleDragLeave = () => {
    setDragOverIdx(null);
  };

  const handleDrop = async (e: React.DragEvent, dropIdx: number) => {
    e.preventDefault();
    setDragOverIdx(null);
    if (dragIdx === null || dragIdx === dropIdx) {
      setDragIdx(null);
      return;
    }
    const reordered = [...gallery];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(dropIdx, 0, moved);
    setGallery(reordered);
    setDragIdx(null);

    if (onReorderImages) {
      const order = reordered.map((img, i) => ({ id: img.id, sort_order: i }));
      try {
        await onReorderImages(propertyId, order);
        toast({ type: "success", message: "ترتیب تصاویر بروزرسانی شد." });
      } catch (err: any) {
        toast({ type: "error", message: err?.message || "خطا در تغییر ترتیب" });
        setGallery(gallery);
      }
    }
  };

  const handleDragEnd = () => {
    setDragIdx(null);
    setDragOverIdx(null);
  };

  return (
    <div className="w-full min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">{gallery.length.toLocaleString("fa-IR")} عکس · {videos.length.toLocaleString("fa-IR")} ویدئو</p>
        {gallery.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {readOnly ? "نمایش‌فقط — شما امکان ویرایش تصاویر این ملک را ندارید" : "برای حذف، روی تصویر هاور کنید · برای تغییر ترتیب بکشید"}
          </p>
        )}
      </div>
      {gallery.length === 0 && (
        <div className="mb-4 py-12 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center">
            <Image size="1.25rem" className="text-muted-foreground" />
          </div>
          <p className="text-sm font-medium">هنوز تصویری برای این ملک ثبت نشده است</p>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,.mp4,.webm"
        multiple
        className="hidden"
        onChange={handleUpload}
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-4">
        {gallery.map((img, i) => {
          const imgUrl = img.url || `https://images.unsplash.com/photo-${img.id || img}?w=300&h=300&fit=crop&auto=format`;
          const imgKey = img.id || `gallery-img-${i}`;
          const isDragging = dragIdx === i;
          const isDragOver = dragOverIdx === i && dragIdx !== i;
          const isDeleting = deletingId === String(img.id);
          return (
            <div
              key={imgKey}
              draggable={!readOnly}
              onDragStart={(e) => handleDragStart(e, i)}
              onDragOver={(e) => handleDragOver(e, i)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, i)}
              onDragEnd={handleDragEnd}
              className={cx(
                "aspect-square rounded-xl overflow-hidden bg-secondary group cursor-pointer relative transition-all duration-150",
                isDragging && "opacity-40 scale-95",
                isDragOver && "ring-2 ring-primary ring-offset-2"
              )}
            >
              <img
                src={imgUrl}
                alt={`تصویر ${i + 1}`}
                className="w-full h-full object-contain transition-transform duration-300 pointer-events-none"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
              {!readOnly && (
              <button
                onClick={(e) => { e.stopPropagation(); setConfirmDeleteImg(img); }}
                disabled={isDeleting}
                className="absolute top-2 right-2 w-6 h-6 bg-card/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
              >
                {isDeleting ? <Loader2 size="1rem" className="text-red-600 dark:text-red-300 animate-spin" /> : <X size="1rem" className="text-red-600 dark:text-red-300" />}
              </button>
              )}
              {!readOnly && (
              <div className="absolute top-2 left-2 w-6 h-6 bg-card/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing">
                <GripVertical size="1rem" className="text-muted-foreground" />
              </div>
              )}
              <div className="absolute bottom-1.5 left-1.5 bg-black/50 text-white text-[0.875rem] px-1.5 py-0.5 rounded font-mono">{i + 1}</div>
            </div>
          );
        })}
        {!readOnly && (gallery.length < MAX_PROPERTY_IMAGES || videos.length < 3) && (
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className={cx(
            "aspect-square rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors",
            uploading && "opacity-60 pointer-events-none"
          )}
        >
          {uploading ? (
            <><Loader2 size="1.25rem" className="text-primary animate-spin mb-2" /><span className="text-xs text-muted-foreground">در حال آپلود…</span></>
          ) : (
            <><Upload size="1.25rem" className="text-muted-foreground mb-2" /><span className="text-xs text-muted-foreground">افزودن عکس و ویدئو</span></>
          )}
        </button>
        )}
      </div>
      <p className="mb-3 text-xs text-muted-foreground">عکس: JPG/PNG/WebP تا ۵ مگابایت؛ ویدئو: MP4/WebM تا ۵۰ مگابایت، حداکثر سه ویدئو.</p>
      {videoError ? <div role="alert" className="mb-4 text-sm text-destructive">{videoError}<button type="button" onClick={() => setVideoRevision(value => value + 1)} className="mr-3 underline">تلاش دوباره دریافت ویدئوها</button></div> : null}
      <div className="grid gap-3 sm:grid-cols-2">{videos.map((video, index) => <div key={video.id} className="space-y-2 rounded-xl border border-border p-3 bg-card"><video src={video.url} controls playsInline preload="metadata" aria-label={`ویدئوی ملک ${index + 1}`} className="aspect-video w-full rounded-lg bg-black"/>{!readOnly ? <button type="button" disabled={uploading} onClick={() => setDeleteVideoId(video.id)} className="rounded-lg border border-border px-3 py-2 text-sm">حذف ویدئو {index + 1}</button> : null}</div>)}</div>
      <ConfirmModal open={deleteVideoId !== null} title="حذف ویدئو؟" danger message="این ویدئو از گالری ملک حذف می‌شود." onCancel={() => setDeleteVideoId(null)} onConfirm={async () => {
        if (readOnly || deleteVideoId === null || uploading) return;
        setUploading(true);
        try {
          const response = await apiFetch(`/properties/api/properties/${propertyId}/videos/${deleteVideoId}/`, {method: "DELETE"}, getCsrfToken());
          if (!response.ok) throw new Error(apiErrorMessage(await readJson(response), "حذف ویدئو انجام نشد."));
          setVideos(previous => previous.filter(video => video.id !== deleteVideoId)); setDeleteVideoId(null);
        } catch (err) {toast({type: "error", message: err instanceof Error ? err.message : "حذف ویدئو انجام نشد."});}
        finally {setUploading(false);}
      }}/>
      <ConfirmModal
        open={!!confirmDeleteImg}
        title="حذف تصویر؟"
        danger
        message="این تصویر برای همیشه حذف خواهد شد. این عملیات غیرقابل بازگشت است."
        onConfirm={() => { if (confirmDeleteImg) handleDelete(confirmDeleteImg); }}
        onCancel={() => setConfirmDeleteImg(null)}
      />
    </div>
  );
}

export { GalleryTab };
