import manifest from '@/lib/landmark-photos.json';
import citySamples from '@/lib/city-sample-photos.json';
import { useI18n } from '@/lib/i18n';

type PhotoMeta = {place:string;placeAr:string;kind:string;detailCrop?:boolean};
export function landmarkPhoto(src?: string) {
  const entry = src ? (manifest.photos as Record<string, PhotoMeta>)[src] ?? (citySamples.photos as Record<string, PhotoMeta>)[src] : undefined;
  return entry;
}

export function LandmarkPhotoNote({src}: {src?: string}) {
  const {lang} = useI18n();
  const photo = landmarkPhoto(src);
  if(!photo) return null;
  return (
    <div data-testid="landmark-photo-credit" className="space-y-1 rounded-xl bg-secondary/70 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
      <p className="font-semibold text-foreground">{lang==='ar'?photo.placeAr:photo.place}</p>
      <p>{lang==='ar'
        ? 'مشهد مولّد بالكامل بالذكاء الاصطناعي لهذا المكان. المشكلة توضيحية وليست دليلاً على حادث حقيقي.'
        : 'Entirely AI-generated scene of this place. The issue is illustrative, not evidence of a real incident.'}</p>
      {photo.detailCrop && <p>{lang==='ar'?'تفصيل مقتطع من المشهد التجريبي، وليس صورة من بلاغ إضافي.':'Detail crop of the demo scene, not a photo from an additional report.'}</p>}
    </div>
  );
}
