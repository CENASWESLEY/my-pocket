"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { ProfileAvatar } from "@/components/ui/profile-avatar";
import { tr } from "@/lib/i18n";
import type { UserProfile } from "@/features/finance/types";
import { isUserProfile } from "../services/profile";

/** Crop and resize entirely on the device; persist only the small finished avatar. */
export function ProfileEditor({
  profile,
  onSave,
  onClose,
}: {
  profile: UserProfile;
  onSave: (profile: UserProfile) => boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [source, setSource] = useState("");
  const [position, setPosition] = useState(35);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source);
    },
    [source],
  );

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError(tr("เลือกรูป JPG, PNG, WebP หรือ AVIF ขนาดไม่เกิน 10 MB"));
      return;
    }
    setPosition(35);
    setZoom(1);
    setBusy(true);
    setSource(URL.createObjectURL(file));
  }

  async function save() {
    setError("");
    setBusy(true);
    try {
      let nextAvatar = avatar;
      if (source) {
        const photo = image.current;
        if (!photo) throw new Error();
        await photo.decode();
        const side = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 320;
        const context = canvas.getContext("2d");
        if (!context || !side) throw new Error();
        context.drawImage(
          photo,
          (photo.naturalWidth - side) / 2,
          ((photo.naturalHeight - side) * position) / 100,
          side,
          side,
          0,
          0,
          320,
          320,
        );
        nextAvatar = canvas.toDataURL("image/jpeg", 0.85);
      }
      const next = { name: name.trim(), ...(nextAvatar ? { avatar: nextAvatar } : {}) };
      if (!isUserProfile(next)) {
        setError(tr("กรอกชื่อไม่เกิน 80 ตัวอักษร และตรวจสอบรูปโปรไฟล์"));
      } else if (onSave(next)) onClose();
      else setError(tr("บันทึกโปรไฟล์ไม่ได้ กรุณาตรวจพื้นที่จัดเก็บแล้วลองอีกครั้ง"));
    } catch {
      setError(tr("อ่านรูปไม่ได้ กรุณาลองรูป JPG หรือ PNG อีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={tr("แก้ไขโปรไฟล์")} onClose={onClose}>
      <form
        className="profile-editor"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="profile-photo-preview">
          {source ? (
            <img
              ref={image}
              src={source}
              alt={tr("ตัวอย่างรูปโปรไฟล์")}
              style={{
                objectPosition: `50% ${position}%`,
                transform: `scale(${zoom})`,
                transformOrigin: `50% ${position}%`,
              }}
              onLoad={() => setBusy(false)}
              onError={() => {
                setBusy(false);
                setSource("");
                setError(tr("อ่านรูปไม่ได้ กรุณาลองรูป JPG หรือ PNG อีกครั้ง"));
              }}
            />
          ) : (
            <ProfileAvatar profile={{ name, ...(avatar ? { avatar } : {}) }} />
          )}
        </div>
        <div className="profile-photo-actions">
          <button className="button secondary" type="button" onClick={() => input.current?.click()}>
            {tr("เปลี่ยนรูปโปรไฟล์")}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setSource("");
              setAvatar(undefined);
              setBusy(false);
            }}
          >
            {tr("ใช้รูปเริ่มต้น")}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            aria-label={tr("เลือกรูปโปรไฟล์")}
            onChange={selectPhoto}
          />
        </div>
        {source && (
          <label>
            {tr("ขยายรูป")}
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
        )}
        {source && (
          <label>
            {tr("ตำแหน่งรูปบน–ล่าง")}
            <input
              type="range"
              min="0"
              max="100"
              value={position}
              onChange={(e) => setPosition(Number(e.target.value))}
            />
          </label>
        )}
        <label>
          {tr("ชื่อที่แสดง")}
          <input
            autoComplete="name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p className="footnote">
          {tr("ชื่อและรูปบันทึกในเบราว์เซอร์นี้ และรวมอยู่ในไฟล์สำรอง JSON")}
        </p>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button className="button secondary" type="button" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary" disabled={busy} type="submit">
            {tr(busy ? "กำลังบันทึก…" : "บันทึกโปรไฟล์")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
