import { db, reportsTable, pool } from "@workspace/db";
import { logger } from "./seed-logger";
import { homsSamples } from "./homs-samples";
import { readFile } from "node:fs/promises";

const landmarks=JSON.parse(await readFile(new URL("../../artifacts/fixsyria/src/lib/landmark-photos.json",import.meta.url),"utf8")) as {
  reports: {city:string;title:string;photos:string[];repairPhotos?:string[]}[]
};

const samples = [
  {title:"Deep pothole on Al-Mazzeh highway",titleAr:"حفرة عميقة على أوتوستراد المزة",description:"A deep pothole in the right-hand lane is damaging cars and forcing traffic to swerve. Please approach carefully.",descriptionAr:"حفرة عميقة في المسرب الأيمن تضر بالسيارات وتجبر السائقين على الانحراف.",category:"roads",city:"Damascus",location:"Al-Mazzeh highway, near the university",locationAr:"أوتوستراد المزة، بالقرب من الجامعة",lat:33.5069,lng:36.2698,status:"pending",upvotes:128,urgent:true,photos:["/images/sample-road.jpg"]},
  {title:"Exposed cables near the faculty entrance",titleAr:"أسلاك مكشوفة قرب مدخل الكلية",description:"Low-hanging cables beside the main entrance are a hazard for students. The area needs inspection.",descriptionAr:"أسلاك منخفضة قرب المدخل الرئيسي تشكل خطراً على الطلاب وتحتاج إلى فحص.",category:"lighting",city:"Damascus",location:"Damascus University, Faculty of Engineering",locationAr:"جامعة دمشق، كلية الهندسة",lat:33.5106,lng:36.2917,status:"pending",upvotes:96,urgent:true,photos:["/images/sample-lighting.jpg"]},
  {title:"Water main leaking onto the sidewalk",titleAr:"تسرب مياه على الرصيف",description:"Water has been flowing across the pavement since yesterday, making the walkway slippery.",descriptionAr:"المياه تتدفق على الرصيف منذ الأمس وتجعل الممر زلقاً.",category:"water",city:"Damascus",location:"Abu Rummaneh, Al-Jalaa Street",locationAr:"أبو رمانة، شارع الجلاء",lat:33.5208,lng:36.2841,status:"in_progress",upvotes:74,urgent:false,photos:["/images/sample-water.jpg"]},
  {title:"Rubble blocking the pedestrian crossing",titleAr:"أنقاض تسد معبر المشاة",description:"Construction rubble is blocking access to the crossing. Pedestrians have to walk in the road.",descriptionAr:"أنقاض البناء تسد المعبر وتجبر المشاة على السير في الشارع.",category:"sanitation",city:"Damascus",location:"Bab Touma, near the eastern gate",locationAr:"باب توما، قرب البوابة الشرقية",lat:33.5155,lng:36.3163,status:"scheduled",upvotes:63,urgent:false,photos:["/images/sample-sanitation.jpg"]},
  {title:"Street lighting restored near the park",titleAr:"إصلاح الإنارة قرب الحديقة",description:"The faulty street lamp has been repaired. This sample shows the completed repair workflow.",descriptionAr:"تم إصلاح عمود الإنارة المعطل. هذا مثال توضيحي لمسار الإصلاح المكتمل.",category:"lighting",city:"Damascus",location:"Al-Rawda, Tishreen Park",locationAr:"الروضة، حديقة تشرين",lat:33.5234,lng:36.2688,status:"resolved",upvotes:52,urgent:false,photos:["/images/sample-lighting.jpg"],repairPhotos:["/images/sample-repaired.jpg"]},
  {title:"Damaged bus stop shelter at the square",titleAr:"مظلة موقف حافلات متضررة في الساحة",description:"The shelter roof is damaged and the seating is unusable. Commuters are waiting beside the road.",descriptionAr:"سقف المظلة متضرر والمقاعد غير صالحة للاستخدام. الركاب ينتظرون بجانب الطريق.",category:"transport",city:"Aleppo",location:"Saadallah Al-Jabiri Square",locationAr:"ساحة سعد الله الجابري",lat:36.2062,lng:37.1487,status:"pending",upvotes:87,urgent:false,photos:["/images/sample-transport.jpg"]},
  {title:"Broken pavement on the campus walkway",titleAr:"رصيف متضرر على ممر الجامعة",description:"Loose paving stones make this busy student walkway difficult to use, especially for wheelchair users.",descriptionAr:"بلاط الرصيف المتفكك يعيق مرور الطلاب، وخصوصاً مستخدمي الكراسي المتحركة.",category:"roads",city:"Homs",location:"Al-Baath University, main walkway",locationAr:"جامعة البعث، الممر الرئيسي",lat:34.7057,lng:36.7241,status:"scheduled",upvotes:41,urgent:false,photos:["/images/sample-road.jpg"]},
  {title:"Blocked drain near the waterfront",titleAr:"مصرف مسدود قرب الكورنيش",description:"The storm drain is blocked by debris, causing water to pool across the pedestrian path.",descriptionAr:"مصرف الأمطار مسدود بالمخلفات مما يؤدي إلى تجمع المياه على ممر المشاة.",category:"water",city:"Latakia",location:"Corniche, near the public gardens",locationAr:"الكورنيش، قرب الحدائق العامة",lat:35.5205,lng:35.7757,status:"pending",upvotes:35,urgent:false,photos:["/images/sample-water.jpg"]},
];

try {
  await db.transaction(async tx => {
    await tx.execute((await import("drizzle-orm")).sql`select pg_advisory_xact_lock(9264138)`);
    const existing=await tx.select({id:reportsTable.id}).from(reportsTable).limit(1);
    if(existing.length) {logger("Seed skipped: reports already exist");return;}
    await tx.insert(reportsTable).values([...samples,...homsSamples].map((s,i)=>{
      const local=landmarks.reports.find(r=>r.city===s.city && r.title===s.title);
      return {
        ...s, photos:[...new Set([...(local?.photos??[]),...s.photos])],
        repairPhotos:[...new Set([...(local?.repairPhotos??[]),...(s.repairPhotos || [])])],
        createdAt:new Date(Date.now()-(i+1)*3600000*6),
      };
    }));
    logger("Created illustrative sample reports, including the Homs demo collection");
  });
} finally { await pool.end(); }
