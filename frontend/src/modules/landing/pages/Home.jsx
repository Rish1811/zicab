import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import useReveal from '../hooks/useReveal';
import useEntrance from '../hooks/useEntrance';
import useAutoScroll from '../hooks/useAutoScroll';
import useScrollFx from '../hooks/useScrollFx';
import useMagnetic from '../hooks/useMagnetic';
import useTilt from '../hooks/useTilt';
import splitChars from '../hooks/splitChars';
import { onIntro } from '../hooks/introGate';
import {
  MapPin, Users, ArrowRight, ShieldCheck, Navigation,
  Headphones, Wallet, PhoneCall, Car, Plane, Compass,
  Briefcase, Building2, ShoppingBag, Smartphone, QrCode, ChevronRight,
  Star, BadgeCheck, Megaphone, Bike
} from 'lucide-react';
import { useLanding } from '../landingContentContext';
import useAppModules from '../useAppModules';
import useVehicleTypes from '../useVehicleTypes';
import './home.css';

const initials = (name) =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const Home = ({ openBookingModal, setActiveTab }) => {
  const pageRef = useRef(null);
  const driverRail = useRef(null);

  useReveal(pageRef);
  useScrollFx(pageRef);
  useMagnetic(pageRef);
  useTilt(pageRef);
  useAutoScroll(driverRail, { interval: 3800 });

  /**
   * Hero entrance. Deliberately `set` + `to` with clearProps rather than
   * gsap.from: `from` leaves its targets at opacity 0 until the tween plays, so
   * anything that stops the timeline mid-flight strands them invisible — that is
   * what left a hole where the CTA buttons should be. Here the markup is visible
   * by default, the tween owns the hidden state for its own duration only, and
   * clearProps strips every inline style on completion.
   */
  useEntrance(pageRef, () => {
    const shown = { opacity: 1, y: 0, clearProps: 'opacity,transform' };
    const chars = splitChars(pageRef.current.querySelectorAll('.hero-word'));
    const rest = ['.hero-subtitle', '.hero-cta-group > *', '.badge-item', '.booking-card'];
    let watchdog;

    // Build on the intro, not on mount. Setting the hidden state up front would
    // leave the hero blank behind a curtain that never lifted.
    const off = onIntro(() => {
      gsap.set(chars, { yPercent: 115, opacity: 0 });
      rest.forEach((sel) => gsap.set(sel, { opacity: 0, y: 22 }));

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
        // headline rises character by character out of its line mask
        .to(chars, {
          yPercent: 0,
          opacity: 1,
          duration: 0.8,
          stagger: 0.022,
          clearProps: 'opacity,transform',
        })
        .to('.hero-subtitle', { ...shown, duration: 0.5 }, '-=0.55')
        .to('.hero-cta-group > *', { ...shown, duration: 0.45, stagger: 0.08 }, '-=0.32')
        .to('.badge-item', { ...shown, duration: 0.4, stagger: 0.055 }, '-=0.26')
        .to('.booking-card', { ...shown, duration: 0.7 }, '-=0.7');

      // useEntrance probes the ticker on mount, but this build is deferred until
      // the curtain lifts — by then that probe is long gone. A live ticker always
      // advances a playing timeline within 700ms; if it has not, drop every
      // inline style so the hero is simply visible rather than hidden forever.
      watchdog = setTimeout(() => {
        if (tl.progress() > 0) return;
        tl.kill();
        gsap.set(chars, { clearProps: 'all' });
        rest.forEach((sel) => gsap.set(sel, { clearProps: 'all' }));
      }, 700);
    });

    return () => {
      clearTimeout(watchdog);
      off();
    };
  });

  const [tab, setTab] = useState('city');
  const [pickup, setPickup] = useState('');
  const [drop, setDrop] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [passengers, setPassengers] = useState('1 Passenger');
  const navigate = useNavigate();
  const todayKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const [busFrom, setBusFrom] = useState('');
  const [busTo, setBusTo] = useState('');
  const [busDate, setBusDate] = useState(todayKey);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    openBookingModal();
  };

  // Appzeto Bus: straight to the bus results for the route (sign-in is asked for
  // there if needed).
  const handleBusSearch = (e) => {
    e.preventDefault();
    if (!busFrom.trim() || !busTo.trim()) return;
    navigate('/bus/list', { state: { fromCity: busFrom.trim(), toCity: busTo.trim(), date: busDate || todayKey } });
  };



  // Photos live in Frontend/public/vehicles/ — see that folder's README + ATTRIBUTION
  // before swapping any of them out.
  // Hero badges store an icon name; components cannot be serialised.
const HERO_BADGE_ICONS = { ShieldCheck, Navigation, Headphones, Wallet };

const fallbackVehicles = [
    {
      name: 'Auto Rickshaw',
      type: 'Auto',
      seats: '3 Seats',
      bags: '1 Bag',
      price: '₹17',
      unit: '/km',
      image: '/vehicles/auto.jpg'
    },
    {
      name: 'Maruti Suzuki Swift Dzire',
      type: 'Sedan',
      seats: '4 Seats',
      bags: '2 Bags',
      price: '₹23',
      unit: '/km',
      image: '/vehicles/dzire.jpg'
    },
    {
      name: 'Maruti Suzuki Ertiga',
      type: 'MUV',
      seats: '6 Seats',
      bags: '4 Bags',
      price: '₹33',
      unit: '/km',
      image: '/vehicles/ertiga.jpg'
    },
    {
      name: 'Toyota Innova Crysta',
      type: 'Premium SUV',
      seats: '6 Seats',
      bags: '4 Bags',
      price: '₹35',
      unit: '/km',
      image: '/vehicles/innova-crysta.jpg'
    },
    {
      name: 'Toyota Fortuner',
      type: 'Luxury SUV',
      seats: '7 Seats',
      bags: '4 Bags',
      price: '₹40',
      unit: '/km',
      image: '/vehicles/fortuner.jpg'
    }
  ];

  // All page content comes from the CMS, falling back to the bundled copy so the
  // page is never blank while the request is in flight or if it fails.
  const { services, valueProps, drivers, partners, launchCities, contact, brand, hero } = useLanding();
  // The site's name, from the brand wordmark in the website content ("Appzeto" by default).
  const brandName = [brand.wordmarkPrimary, brand.wordmarkSecondary].filter(Boolean).join(' ') || 'Appzeto';
  // The app's own module list is the source of truth for what Appzeto sells;
  // the CMS list is only a fallback for when it cannot be reached.
  const appModules = useAppModules();
  const serviceCards = appModules.length ? appModules : services;
  const { vehicles } = useVehicleTypes(fallbackVehicles);



  return (
    <div className="home-page animate-fade-in" ref={pageRef}>
      {/* HERO SECTION */}
      <section className="hero-section">
        <i className="hero-panel" aria-hidden="true" />
        <div className="hero-backdrop-glow" data-parallax="-140" />
        <div className="container hero-container">
          {/* Left Content */}
          <div className="hero-left" data-hero-exit>
            {/* each word gets a clipping mask so it can rise into view */}
            {/* Split per word so each keeps its own clipping mask and rise-in
                animation; the copy itself comes from the CMS. */}
            <h1 className="hero-title">
              {[hero.titleLine1, hero.titleLine2].map((line, lineIndex) => (
                <span className="hero-line" key={lineIndex}>
                  {String(line || '').split(/\s+/).filter(Boolean).map((word, wordIndex, words) => (
                    <span key={wordIndex}>
                      <span className={lineIndex === 1 ? 'hero-word teal-text' : 'hero-word'}>{word}</span>
                      {wordIndex < words.length - 1 ? ' ' : null}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p className="hero-subtitle">{hero.subtitle}</p>

            <div className="hero-cta-group">
              <button className="btn btn-teal hero-btn-main" data-magnetic onClick={openBookingModal}>
                {hero.primaryCta} <ArrowRight size={18} />
              </button>
              <button className="btn btn-outline-light hero-btn-app" onClick={() => setActiveTab('contact')}>
                <Smartphone size={18} /> {hero.secondaryCta}
              </button>
            </div>

            {/* Trust Badges */}
            <div className="hero-trust-badges">
              {(hero.badges || []).map((badge, index) => {
                const BadgeIcon = HERO_BADGE_ICONS[badge.icon] || ShieldCheck;
                return (
                  <div className="badge-item" key={index}>
                    <BadgeIcon size={16} color="#06A4A5" />
                    <span>{badge.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Ride Booking Card */}
          <div className="hero-right">
            <div className="booking-card">
              {/* Tabs */}
              <div className="booking-tabs">
                {[
                  { id: 'city', label: 'City Ride' },
                  { id: 'outstation', label: 'Outstation' },
                  { id: 'airport', label: 'Airport Transfer' },
                  { id: 'bus', label: 'Bus' },
                ].map((t) => (
                  <button
                    key={t.id}
                    className={`b-tab ${tab === t.id ? 'active' : ''}`}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'bus' ? (
                <form onSubmit={handleBusSearch} className="booking-form">
                  <div className="field-group">
                    <label>From</label>
                    <div className="field-input-wrap">
                      <input type="text" placeholder="Leaving from (city)" value={busFrom} onChange={(e) => setBusFrom(e.target.value)} required />
                      <MapPin className="field-icon" size={16} color="#06A4A5" />
                    </div>
                  </div>
                  <div className="field-group">
                    <label>To</label>
                    <div className="field-input-wrap">
                      <input type="text" placeholder="Going to (city)" value={busTo} onChange={(e) => setBusTo(e.target.value)} required />
                      <MapPin className="field-icon" size={16} color="#06A4A5" />
                    </div>
                  </div>
                  <div className="field-group">
                    <label>Travel Date</label>
                    <div className="field-input-wrap">
                      <input type="date" min={todayKey} value={busDate} onChange={(e) => setBusDate(e.target.value)} required />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-teal w-full booking-submit-btn">
                    Search Buses
                  </button>
                </form>
              ) : (
              <form onSubmit={handleSearchSubmit} className="booking-form">
                <div className="field-group">
                  <label>Pickup Location</label>
                  <div className="field-input-wrap">
                    <input 
                      type="text" 
                      placeholder="Enter pickup location" 
                      value={pickup}
                      onChange={(e) => setPickup(e.target.value)}
                    />
                    <MapPin className="field-icon" size={16} color="#06A4A5" />
                  </div>
                </div>

                <div className="field-group">
                  <label>Drop Location</label>
                  <div className="field-input-wrap">
                    <input 
                      type="text" 
                      placeholder="Enter drop location" 
                      value={drop}
                      onChange={(e) => setDrop(e.target.value)}
                    />
                    <MapPin className="field-icon" size={16} color="#06A4A5" />
                  </div>
                </div>

                <div className="field-row">
                  <div className="field-group">
                    <label>Date & Time</label>
                    <div className="field-input-wrap">
                      <input 
                        type="text" 
                        placeholder="Select Date & Time" 
                        value={dateTime}
                        onFocus={(e) => e.target.type = 'datetime-local'}
                        onChange={(e) => setDateTime(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label>Passengers</label>
                    <div className="field-input-wrap">
                      <select value={passengers} onChange={(e) => setPassengers(e.target.value)}>
                        <option value="1 Passenger">1 Passenger</option>
                        <option value="2 Passengers">2 Passengers</option>
                        <option value="4 Passengers">4 Passengers</option>
                        <option value="6 Passengers">6 Passengers</option>
                      </select>
                    </div>
                  </div>
                </div>

                <button type="submit" className="btn btn-teal w-full booking-submit-btn">
                  Find My Ride
                </button>
              </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* OUR SERVICES SECTION */}
      <section className="section-padding services-section">
        <div className="container">
          <div className="section-title-group" data-reveal>
            <div>
              <span className="eyebrow"><span className="eyebrow-num">01</span> What We Move</span>
              <h2 className="section-title" data-reveal-mask><span>Our Services</span></h2>
            </div>
          </div>

          <div className="services-grid" data-reveal-stagger>
            {serviceCards.map((s) => {
              // Modules carry a real icon image; the CMS fallback carries a
              // lucide component instead.
              const IconComp = typeof s.icon === 'function' ? s.icon : null;
              return (
                <div
                  key={s.id}
                  className="service-card"
                  onClick={() => setActiveTab('services')}
                >
                  <div className="service-icon-wrapper">
                    {s.image ? (
                      <img src={s.image} alt="" className="service-icon-img" loading="lazy" onError={(e) => { e.currentTarget.replaceWith(Object.assign(document.createElement('span'), { className: 'service-icon-fallback', textContent: (s.title || '?').trim().charAt(0) })); }} />
                    ) : IconComp ? (
                      <IconComp size={22} color="#06282A" />
                    ) : null}
                  </div>
                  <h3 className="service-card-title">{s.title}</h3>
                  {s.desc && <p className="service-card-desc">{s.desc}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE Appzeto? SECTION */}
      <section className="why-us-section">
        <div className="container">
          <div className="why-head">
            <span className="eyebrow"><span className="eyebrow-num">02</span> The Difference</span>
            <h2 className="section-title light mb-10" data-reveal-mask><span>Why Choose {brandName}?</span></h2>
          </div>

          <div className="why-us-grid" data-reveal-stagger>
            {valueProps.map((v, idx) => {
              const IconComponent = v.icon;
              return (
                <div key={idx} className="why-us-card">
                  <div className="why-icon-box">
                    <IconComponent size={20} color="#06A4A5" />
                  </div>
                  <div className="why-content">
                    <h4 className="why-title">{v.title}</h4>
                    <p className="why-desc">{v.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* POPULAR VEHICLES SECTION */}
      <section className="section-padding vehicles-section">
        <div className="container">
          <div className="section-title-group" data-reveal>
            <div>
              <span className="eyebrow"><span className="eyebrow-num">03</span> The Fleet</span>
              <h2 className="section-title" data-reveal-mask><span>Popular Vehicles</span></h2>
            </div>
          </div>

          {/* Two identical tracks: the first slides left by exactly its own
              width plus one gap, at which point the second sits where the
              first began, so the loop has no visible seam and no end. */}
          <div className="vehicles-marquee">
            {[0, 1].map((pass) => (
            <div className="vehicles-track" key={pass} aria-hidden={pass === 1}>
            {vehicles.map((v, i) => (
              <div key={i} className="vehicle-card" data-tilt>
                <div className="vehicle-img-container" data-img-parallax>
                  <img src={v.image} alt={v.name} className="vehicle-img" loading="lazy" />
                  <span className="vehicle-type-badge">{v.type}</span>
                </div>
                <div className="vehicle-card-body">
                  <h3 className="vehicle-name">{v.name}</h3>
                  <div className="vehicle-specs">
                    {v.seats && <span><Users size={14} /> {v.seats}</span>}
                    {v.bags && <span><Briefcase size={14} /> {v.bags}</span>}
                  </div>

                  <div className="vehicle-price-row">
                    {/* No price row at all when the vehicle has no configured
                        rate — better than showing an empty or invented one. */}
                    <div className="price-tag">
                      {v.price ? (
                        <>
                          <span className="price-num">{v.price}</span>
                          <span className="price-unit">{v.unit}</span>
                        </>
                      ) : null}
                    </div>
                    <button 
                      className="btn btn-outline-teal btn-sm"
                      onClick={openBookingModal}
                    >
                      Book Now
                    </button>
                  </div>
                </div>
              </div>
            ))}
            </div>
            ))}
          </div>
        </div>
      </section>

      {/* MEET OUR DRIVERS SECTION */}
      <section className="section-padding drivers-section">
        <div className="container">
          <div className="section-title-group" data-reveal>
            <div>
              <span className="eyebrow"><span className="eyebrow-num">04</span> Who Drives You</span>
              <h2 className="section-title light" data-reveal-mask><span>Meet Our Drivers</span></h2>
              <p className="section-sub">Every {brandName} captain is background-verified, police-checked and rated by real riders.</p>
            </div>
            <button className="section-link" onClick={() => setActiveTab('driver')}>
              Become a Driver <ChevronRight size={16} />
            </button>
          </div>

          <div className="drivers-grid snap-row" data-reveal-stagger ref={driverRail}>
            {drivers.map((d, i) => (
              <div key={i} className="driver-card" data-tilt>
                <div className="driver-top">
                  <div className="avatar driver-photo">
                    {initials(d.name)}
                    <img
                      src={d.photo}
                      alt={d.name}
                      loading="lazy"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  </div>
                  <span className={`driver-badge ${d.badge === 'Top Driver' ? 'top' : ''}`}>
                    <BadgeCheck size={12} /> {d.badge}
                  </span>
                </div>

                <h3 className="driver-name">{d.name}</h3>

                <div className="driver-rating">
                  <Star size={14} color="#FBBF24" fill="#FBBF24" />
                  <strong>{d.rating}</strong>
                  <span>· {d.trips}</span>
                </div>

                <div className="driver-meta">
                  <div className="dm-row"><ShieldCheck size={14} color="#06A4A5" /> {d.experience}</div>
                  <div className="dm-row"><Car size={14} color="#06A4A5" /> {d.vehicle}</div>
                  <div className="dm-row"><MapPin size={14} color="#06A4A5" /> {d.city}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* OFFICE & LAUNCH CITIES */}
      <section className="section-padding cities-section">
        <div className="container">
          <div className="section-title-group" data-reveal>
            <div>
              <span className="eyebrow"><span className="eyebrow-num">05</span> Coverage</span>
              <h2 className="section-title" data-reveal-mask><span>Where You&apos;ll Find Us</span></h2>
              <p className="section-sub-dark">{contact.addressShort}</p>
            </div>
            <a className="section-link" href={contact.mapsUrl} target="_blank" rel="noreferrer">
              Get Directions <ChevronRight size={16} />
            </a>
          </div>

          <div className="cities-grid" data-reveal-stagger>
            {launchCities.map((c) => (
              <div key={c.name} className="city-card">
                <div className="city-icon"><MapPin size={20} color="#06A4A5" /></div>
                <h3>{c.name}</h3>
                <span>{c.note}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ADVERTISE TEASER */}
      <section className="advertise-teaser">
        <div className="container advertise-teaser-inner" data-reveal>
          <div>
            <span className="at-tag"><Megaphone size={14} /> For Businesses</span>
            <h2 className="at-title">Advertise with {brandName}</h2>
            <p className="at-desc">
              Put your brand in front of thousands of daily riders — across our mobile app, website,
              driver app, home banners, booking screens and push notifications.
            </p>
          </div>
          <button className="btn btn-teal at-btn" onClick={() => setActiveTab('advertise')}>
            Explore Ad Options <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {/* TRUSTED BY & APP DOWNLOAD SECTION */}
      <section className="trusted-app-section">
        <div className="container">
          {/* Trusted Logos */}
          <div className="trusted-block">
            <h3 className="trusted-heading" data-reveal-mask><span>Trusted by Hotels, Airports &amp; Malls</span></h3>
            <div className="partners-marquee" data-marquee-velocity>
              {/* rendered twice so the track loops without a visible seam; the
                  copy is aria-hidden so screen readers do not repeat it */}
              {[0, 1].map((pass) => (
                <div className="partners-track" key={pass} aria-hidden={pass === 1}>
                  {partners.map((p, index) => (
                    <div key={index} className="partner-logo-item">
                      <span className="p-title">{p.name}</span>
                      {p.subtitle && <span className="p-sub">{p.subtitle}</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* App Download Banner */}
          <div className="app-download-banner" data-reveal>
            <div className="app-banner-left">
              <h2 className="app-banner-title">Download {brandName} App</h2>
              <p className="app-banner-desc">Book rides on the go, anytime, anywhere.</p>

              <div className="app-store-btns flex gap-4 mt-6">
                {/* Falls back to the placeholder icon until a QR image is uploaded. */}
                <div className="qr-box">
                  {brand.playStoreQr || brand.appStoreQr ? (
                    <img
                      src={brand.playStoreQr || brand.appStoreQr}
                      alt="Scan to download the app"
                      style={{ width: 64, height: 64, objectFit: 'contain' }}
                    />
                  ) : (
                    <QrCode size={40} color="#06282A" />
                  )}
                </div>
                <div className="store-btns-column">
                  {[
                    { url: brand.playStoreUrl, sub: 'GET IT ON', name: 'Google Play' },
                    { url: brand.appStoreUrl, sub: 'Download on the', name: 'App Store' },
                  ].map((badge) => {
                    const Tag = badge.url ? 'a' : 'div';
                    const props = badge.url ? { href: badge.url, target: '_blank', rel: 'noreferrer' } : {};
                    return (
                      <Tag key={badge.name} className="store-btn" {...props}>
                        <span className="st-sub">{badge.sub}</span>
                        <span className="st-name">{badge.name}</span>
                      </Tag>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="app-banner-right">
              <div className="mockup-phone" data-parallax="-70">
                <div className="mockup-screen">
                  <div className="m-header">
                    <span className="m-logo">{brandName}</span>
                  </div>
                  <div className="m-body">
                    <p className="m-tag">Your Ride. Our Priority.</p>
                    <div className="m-btn">Book a Ride</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};

export default Home;
