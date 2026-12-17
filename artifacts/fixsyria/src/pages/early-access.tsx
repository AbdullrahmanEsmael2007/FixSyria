import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronRight, MapPin, Menu, Plus, ShieldCheck } from 'lucide-react';
import { useSignupEarlyAccess } from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';
import './early-access.css';

const copy = {
  en: {
    nav: 'The idea', preview: 'Preview', map: 'Explore the live map', join: 'Join the waitlist',
    eyebrow: 'A BETTER WAY TO CARE FOR OUR CITIES',
    headline1: 'A better city', headline2: 'starts with', headline3: 'being heard.',
    intro: 'From a broken streetlight to a road that needs repair, FixSyria gives every neighborhood a way to speak up and see what happens next.',
    email: 'Email address', placeholder: 'Your email address', submit: 'Get early access', sending: 'Joining...',
    privacy: 'Just launch updates. No spam, ever.', success: "You're on the list. We'll be in touch!", error: 'Something went wrong. Please try again.',
    scroll: 'DISCOVER THE IDEA', status: 'COMING SOON',
    sectionLabel: 'THE IDEA', sectionTitle: 'Small reports. Real change.',
    sectionBody: 'The little things add up. FixSyria helps communities bring everyday infrastructure problems into view, support the issues that matter, and follow progress from report to repair.',
    step1: 'Spot it', step1Body: 'See something that needs attention? Put it on the map.',
    step2: 'Back it', step2Body: 'Give important local issues the support they deserve.',
    step3: 'Follow it', step3Body: 'Stay in the loop as the work moves forward.',
    previewLabel: 'A FIRST LOOK', previewTitle: 'Your city, in the picture.', previewBody: 'A simple place to find issues near you, make your voice count, and see what is changing.',
    previewNote: 'Illustrative product preview, not live reports',
    mockTitle: 'Your neighborhood, in focus.', mockSub: 'See what needs attention around you.',
    mockSearch: 'Search a street or neighborhood', mockTab1: 'All issues', mockTab2: 'Nearby', mockTab3: 'In progress',
    mockCard: 'A clearer path forward', mockCardBody: 'Report a problem, gather support, follow the fix.', mockAction: 'Report an issue',
    mockPin1: 'Road repair', mockPin2: 'Street lighting', mockPin3: 'Water service',
    footerLine: 'A little care goes a long way.', footerJoin: 'Be part of what comes next.', footerAction: 'Get early access',
    footerNote: 'Made for the places we call home.',
  },
  ar: {
    nav: 'الفكرة', preview: 'نظرة أولى', map: 'استكشف الخريطة', join: 'انضم إلى القائمة',
    eyebrow: 'طريقة أفضل للعناية بمدننا',
    headline1: 'مدينة أفضل', headline2: 'تبدأ عندما', headline3: 'يُسمع صوتك.',
    intro: 'من إنارة شارع معطّلة إلى طريق يحتاج إلى إصلاح، يمنح أصلح سوريا كل حيّ وسيلة للتعبير ومتابعة ما يحدث بعد ذلك.',
    email: 'البريد الإلكتروني', placeholder: 'بريدك الإلكتروني', submit: 'احصل على وصول مبكر', sending: 'جارٍ التسجيل...',
    privacy: 'تحديثات الإطلاق فقط. بلا رسائل مزعجة.', success: 'أنت الآن في القائمة. سنتواصل معك قريباً!', error: 'حدث خطأ. يرجى المحاولة مرة أخرى.',
    scroll: 'اكتشف الفكرة', status: 'قريباً',
    sectionLabel: 'الفكرة', sectionTitle: 'بلاغات بسيطة. تغيير حقيقي.',
    sectionBody: 'التفاصيل الصغيرة تصنع فرقاً. يساعد أصلح سوريا المجتمعات على إظهار مشكلات البنية التحتية اليومية، ودعم القضايا المهمة، ومتابعة التقدّم من البلاغ حتى الإصلاح.',
    step1: 'لاحظها', step1Body: 'هل رأيت شيئاً يحتاج إلى اهتمام؟ ضعه على الخريطة.',
    step2: 'ادعمها', step2Body: 'امنح قضايا منطقتك المهمة الدعم الذي تستحقه.',
    step3: 'تابعها', step3Body: 'ابقَ على اطلاع مع تقدّم أعمال الإصلاح.',
    previewLabel: 'نظرة أولى', previewTitle: 'مدينتك في الصورة.', previewBody: 'مكان بسيط لاكتشاف المشكلات القريبة، وإيصال صوتك، ومعرفة ما يتغير.',
    previewNote: 'تصوّر توضيحي للمنتج، وليست بلاغات حقيقية',
    mockTitle: 'حيّك بوضوح.', mockSub: 'تعرّف على ما يحتاج إلى اهتمام بالقرب منك.',
    mockSearch: 'ابحث عن شارع أو حي', mockTab1: 'كل البلاغات', mockTab2: 'بالقرب منك', mockTab3: 'قيد العمل',
    mockCard: 'خطوة واضحة نحو الإصلاح', mockCardBody: 'بلّغ عن مشكلة، اجمع الدعم، وتابع الإصلاح.', mockAction: 'أبلغ عن مشكلة',
    mockPin1: 'إصلاح الطريق', mockPin2: 'إنارة الشارع', mockPin3: 'خدمة المياه',
    footerLine: 'الاهتمام الصغير يصنع فرقاً كبيراً.', footerJoin: 'كن جزءاً مما يأتي.', footerAction: 'احصل على وصول مبكر',
    footerNote: 'صُنع للأماكن التي نسميها وطناً.',
  },
};

export default function EarlyAccess() {
  const { lang, setLang } = useI18n();
  const t = copy[lang];
  const [email, setEmail] = useState('');
  const signup = useSignupEarlyAccess();
  const state = signup.isPending ? 'sending' : signup.isSuccess ? 'success' : signup.isError ? 'error' : 'idle';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signup.isPending) return;
    signup.mutate({ data: { email } }, { onSuccess: () => setEmail('') });
  }

  return (
    <div className="early-page">
      <header className="early-header early-wrap">
        <Link href="/" className="early-brand" aria-label="FixSyria early access">
          <img src={`${import.meta.env.BASE_URL}favicon.svg?v=syria-check`} alt="" width="36" height="36" />
          <span>FixSyria<span className="early-brand-dot">.</span></span>
        </Link>
        <nav className="early-nav" aria-label="Main navigation">
          <a href="#idea">{t.nav}</a>
          <a href="#preview">{t.preview}</a>
          <Link href="/map">{t.map} <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </nav>
        <div className="early-header-actions">
          <button className="early-lang" type="button" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}>{lang === 'en' ? 'عربي' : 'EN'}</button>
          <a className="early-nav-cta" href="#signup">{t.join} <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
      </header>

      <main>
        <section className="early-hero early-wrap" aria-labelledby="hero-title">
          <div className="early-hero-copy">
            <span className="early-kicker"><span className="early-kicker-mark" />{t.eyebrow}</span>
            <h1 id="hero-title">{t.headline1}<br />{t.headline2}<br /><em>{t.headline3}</em></h1>
            <p className="early-intro">{t.intro}</p>
            <form id="signup" className="early-form" onSubmit={submit}>
              <label htmlFor="early-email">{t.email}</label>
              <div className="early-form-row">
                <input id="early-email" name="email" type="email" autoComplete="email" required minLength={5} maxLength={254} placeholder={t.placeholder} value={email} onChange={(e) => { setEmail(e.target.value); if (state !== 'sending' && state !== 'idle') signup.reset(); }} disabled={state === 'sending'} />
                <button type="submit" disabled={state === 'sending'}>{state === 'sending' ? t.sending : t.submit}<ArrowRight size={18} aria-hidden="true" /></button>
              </div>
              <p className={`early-form-note ${state === 'error' ? 'early-form-error' : ''}`} role="status" aria-live="polite">
                {state === 'success' ? <><Check size={15} aria-hidden="true" />{t.success}</> : state === 'error' ? t.error : <><ShieldCheck size={15} aria-hidden="true" />{t.privacy}</>}
              </p>
            </form>
            <a href="#idea" className="early-scroll"><ArrowDown size={16} aria-hidden="true" />{t.scroll}</a>
          </div>

          <div className="early-hero-art" aria-hidden="true">
            <div className="early-art-orbit early-art-orbit-one" /><div className="early-art-orbit early-art-orbit-two" />
            <div className="early-art-label">01 / 03 <span>{t.status}</span></div>
            <div className="early-art-card early-art-card-top"><span className="early-art-icon"><MapPin size={21} /></span><span>{t.mockPin2}<small>33.5138° N &nbsp; 36.2765° E</small></span><Check size={16} /></div>
            <div className="early-art-center"><span className="early-art-ring"><span className="early-art-pin"><MapPin size={44} strokeWidth={1.6} fill="currentColor" /></span></span></div>
            <div className="early-art-card early-art-card-bottom"><span className="early-art-plus"><Plus size={19} /></span><span>{t.mockCard}<small>{t.mockPin1} · {t.mockPin3}</small></span><ArrowUpRight size={17} /></div>
            <div className="early-art-caption">FIXSYRIA <span>✳</span> 2026</div>
          </div>
        </section>

        <section id="idea" className="early-idea">
          <div className="early-wrap early-idea-grid">
            <div><span className="early-section-tag"><span>01</span> / {t.sectionLabel}</span><h2>{t.sectionTitle}</h2><p>{t.sectionBody}</p></div>
            <div className="early-steps">
              {([['01', t.step1, t.step1Body], ['02', t.step2, t.step2Body], ['03', t.step3, t.step3Body]] as const).map(([number, title, body]) => <div className="early-step" key={number}><span>{number}</span><div><h3>{title}</h3><p>{body}</p></div><ChevronRight size={18} aria-hidden="true" /></div>)}
            </div>
          </div>
        </section>

        <section id="preview" className="early-preview early-wrap">
          <div className="early-preview-heading"><div><span className="early-section-tag"><span>02</span> / {t.previewLabel}</span><h2>{t.previewTitle}</h2><p>{t.previewBody}</p></div><span className="early-preview-note">{t.previewNote}</span></div>
          <div className="early-product" aria-label={t.previewNote}>
            <div className="early-product-top"><span className="early-product-logo"><img src={`${import.meta.env.BASE_URL}favicon.svg?v=syria-check`} alt="" width="25" height="25" /> FixSyria<span>.</span></span><span className="early-product-menu"><Menu size={18} /></span></div>
            <div className="early-product-inner">
              <div className="early-product-sidebar"><span className="early-product-overline">FIXSYRIA / MAP</span><h3>{t.mockTitle}</h3><p>{t.mockSub}</p><div className="early-product-search">⌕ <span>{t.mockSearch}</span></div><div className="early-product-tabs"><span>{t.mockTab1}</span><span>{t.mockTab2}</span><span>{t.mockTab3}</span></div><div className="early-product-list"><span className="early-list-icon orange"><MapPin size={17} /></span><div><strong>{t.mockPin1}</strong><small>01 / {t.mockTab1}</small></div><ArrowUpRight size={15} /></div><div className="early-product-list"><span className="early-list-icon green"><MapPin size={17} /></span><div><strong>{t.mockPin2}</strong><small>02 / {t.mockTab3}</small></div><ArrowUpRight size={15} /></div><div className="early-product-list"><span className="early-list-icon blue"><MapPin size={17} /></span><div><strong>{t.mockPin3}</strong><small>03 / {t.mockTab1}</small></div><ArrowUpRight size={15} /></div><div className="early-product-add"><Plus size={16} />{t.mockAction}</div></div>
              <div className="early-product-map"><div className="early-map-grid" /><svg className="early-map-roads" viewBox="0 0 720 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-20 112 C135 138 231 103 370 116 S595 175 755 98M-20 310 C155 270 225 340 376 301 S593 260 750 336M108 -20 C159 108 170 236 205 490M480 -20 C437 130 517 210 475 490M678 -20 C599 120 626 300 650 490" /><path className="minor" d="M-30 205 C125 220 280 175 385 201 S590 250 750 216M-30 400 C154 393 274 411 382 380 S588 419 750 390M311 -20 C286 140 330 296 289 490M557 -20 C550 114 541 290 558 490" /></svg><div className="early-map-pin pin-one"><MapPin size={22} fill="currentColor" /></div><div className="early-map-pin pin-two"><MapPin size={22} fill="currentColor" /></div><div className="early-map-pin pin-three"><MapPin size={22} fill="currentColor" /></div><div className="early-map-floating"><span className="early-list-icon orange"><MapPin size={17} /></span><div><strong>{t.mockPin1}</strong><small>{t.mockTab1}</small></div><ArrowUpRight size={14} /></div><div className="early-map-scale">33.5138° N &nbsp; 36.2765° E</div></div>
            </div>
          </div>
        </section>

        <section className="early-bottom"><div className="early-wrap early-bottom-inner"><div><span className="early-section-tag"><span>03</span> / FIXSYRIA</span><p>{t.footerLine}</p><h2>{t.footerJoin}</h2></div><a href="#signup">{t.footerAction}<ArrowUpRight size={20} aria-hidden="true" /></a></div></section>
      </main>
      <footer className="early-footer early-wrap"><span>© {new Date().getFullYear()} FixSyria</span><span>{t.footerNote}</span><Link href="/map">{t.map} <ArrowUpRight size={14} aria-hidden="true" /></Link></footer>
    </div>
  );
}
