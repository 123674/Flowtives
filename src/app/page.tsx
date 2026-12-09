'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Calendar, CalendarDays, Check, CircleHelp, Clock3, CloudUpload, FileText, LayoutDashboard, LogOut, Menu, MessageCircle, Sparkles, User, X } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import yourDayImage from './components/ftv.jpg'
import featureImage from './components/ftv2.png'
import studentImage from './components/ftv3.png'

const plans = [
  { time: '05:00 PM', title: 'Badminton', detail: 'Move your body · 60 min', color: 'mint', icon: '🏸' },
  { time: '06:15 PM', title: 'Review lecture notes', detail: 'Biology · 35 min', color: 'lavender', icon: '📚' },
  { time: '07:00 PM', title: 'Dinner + reset', detail: 'Take a proper break · 45 min', color: 'peach', icon: '🍜' },
]

const stories = [
  {
    label: 'YOUR DAY, YOUR CALL',
    title: 'Shape a day that works for you.',
    description: 'Start with a thoughtful plan, then make it your own.',
    image: yourDayImage,
    alt: 'Flowtives AI planning chat open on a phone.',
  },
  {
    label: 'BUILT AROUND REAL LIFE',
    title: 'More than a calendar.',
    description: 'Make space for classes, priorities, and everything else.',
    image: featureImage,
    alt: 'Flowtives class schedule displayed in a classroom.',
  },
  {
    label: 'MADE FOR STUDENTS',
    title: 'College is more than class.',
    description: 'Make room for life outside class and time to recharge.',
    image: studentImage,
    alt: 'Flowtives weekly calendar displayed in a classroom.',
  },
]

export default function Home() {
  const [showUpload, setShowUpload] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [fileName, setFileName] = useState('')
  const [toast, setToast] = useState(false)
  const [slideIndex, setSlideIndex] = useState(1)
  const [slideTransition, setSlideTransition] = useState(true)
  const [autoPlay, setAutoPlay] = useState(true)
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const resumeAutoPlay = useRef<number | null>(null)
  const router = useRouter()

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser && (currentUser.emailVerified || currentUser.providerData.some((p) => p.providerId === 'google.com'))) {
        setUser(currentUser)
      } else {
        setUser(null)
      }
    })
    return () => unsubscribe()
  }, [])

  const handleSignOut = async () => {
    setAccountOpen(false)
    await signOut(auth)
  }

  useEffect(() => {
    if (!autoPlay) return

    const timer = window.setTimeout(() => setSlideIndex((index) => index + 1), 7000)
    return () => window.clearTimeout(timer)
  }, [autoPlay, slideIndex])

  useEffect(() => () => {
    if (resumeAutoPlay.current) window.clearTimeout(resumeAutoPlay.current)
  }, [])

  const manuallyNavigate = (index: number) => {
    setAutoPlay(false)
    if (resumeAutoPlay.current) window.clearTimeout(resumeAutoPlay.current)
    resumeAutoPlay.current = window.setTimeout(() => setAutoPlay(true), 10000)
    setSlideIndex(index)
  }

  const handleSlideTransitionEnd = () => {
    if (slideIndex === stories.length + 1 || slideIndex === 0) {
      setSlideTransition(false)
      setSlideIndex(slideIndex === 0 ? stories.length : 1)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setSlideTransition(true))
      })
    }
  }

  const startPlanning = () => {
    setShowUpload(true)
    document.getElementById('top')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const planMyDay = () => {
    router.push(user ? '/calendar' : '/signin')
  }

  return (
    <main className="hero-shell min-h-screen overflow-hidden text-white">
      <div className="sky-image" aria-hidden="true" />
      <div className="sky-wash" aria-hidden="true" />
      <header className="nav-wrap">
        <Link className="wordmark" href="#top" aria-label="Flowtives home">Flowtives</Link>
        <nav className={`${menuOpen ? 'nav-links nav-links-open' : 'nav-links'}`}>
          <Link href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</Link>
          <Link href="#features" onClick={() => setMenuOpen(false)}>Features</Link>
        </nav>
        <div className="nav-actions">
          {user ? (
            <div
              className="nav-account"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAccountOpen(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setAccountOpen(false)
              }}
            >
              <button
                type="button"
                className="nav-avatar-btn"
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
              >
                <User size={18} />
              </button>
              {accountOpen && (
                <div className="nav-account-menu" role="menu">
                  <div className="nav-account-head">
                    <span className="nav-avatar-lg" aria-hidden="true">
                      <User size={20} />
                    </span>
                    <div className="nav-account-meta">
                      <strong>{user.displayName || 'My account'}</strong>
                      {user.email && <small>{user.email}</small>}
                    </div>
                  </div>
                  <Link href="/calendar" className="nav-account-item" role="menuitem" onClick={() => setAccountOpen(false)}>
                    <Calendar size={17} aria-hidden="true" />
                    Calendar
                  </Link>
                  <div className="nav-account-divider" />
                  <Link href="/analytics" className="nav-account-item" role="menuitem" onClick={() => setAccountOpen(false)}>
                    <LayoutDashboard size={17} aria-hidden="true" />
                    Analytics dashboard
                  </Link>
                  <div className="nav-account-divider" />
                  <Link href="/calendar/help" className="nav-account-item" role="menuitem" onClick={() => setAccountOpen(false)}>
                    <CircleHelp size={17} aria-hidden="true" />
                    Help &amp; feedback
                  </Link>
                  <div className="nav-account-divider" />
                  <button type="button" className="nav-account-item" role="menuitem" onClick={handleSignOut}>
                    <LogOut size={17} aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link className="nav-login" href="/signin">Sign in</Link>
              <button className="nav-cta" onClick={startPlanning}>Try Flowtives <ArrowUpRight size={15}/></button>
            </>
          )}
        </div>
        <button className="mobile-menu" aria-label="Toggle menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={22}/> : <Menu size={22}/>}</button>
      </header>

      <section id="top" className="hero-content">
        <div className="eyebrow"><span className="eyebrow-spark"><Sparkles size={13}/></span> YOUR TIME, IN FLOW</div>
        <h1>Find yourself,<br/><span>In time.</span></h1>
        <p className="hero-subtitle">Your AI calendar for college, life, and everything in between.</p>
        <div className="hero-buttons"><button className="primary-button" onClick={planMyDay}>Plan my day <span className="button-arrow"><ArrowRight size={19}/></span></button><Link href="#how-it-works" className="text-button">See how it works <ArrowUpRight size={15}/></Link></div>
        <div className="hero-proof"><div className="avatar-stack"><span>J</span><span>A</span><span>M</span></div><span>Made for busy minds, not busywork.</span></div>
      </section>

      <div className="floating-pill pill-top"><span className="live-dot"/> Your week, getting smarter</div>

      <section className="floating-ui" aria-label="Preview of the Flowtives AI calendar">
        <div className="glass-card upload-card" id="planner">
          <div className="card-heading"><div className="mini-icon blue-icon"><Sparkles size={16}/></div><span>Flowtives AI</span><span className="online-label">ONLINE</span></div>
          <div className="chat-bubble ai-bubble">Hey! Let’s make a plan that actually fits your life. <strong>Upload your timetable</strong> and I’ll take it from here.</div>
          <div className="chat-bubble user-bubble">Can you sort out my week?</div>
          <button className={`upload-drop ${showUpload ? 'upload-drop-active' : ''}`} onClick={() => setShowUpload(!showUpload)}>
            <span className="upload-icon"><CloudUpload size={20}/></span><span className="upload-copy"><strong>{fileName || 'Upload your timetable'}</strong><small>{fileName ? 'Ready to plan your week' : 'PDF, image or spreadsheet'}</small></span><ArrowUpRight size={17}/>
          </button>
          {showUpload && <div className="upload-expanded"><label className="file-label"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx,.doc,.docx" onChange={(e) => setFileName(e.target.files?.[0]?.name || '')}/><span>{fileName ? 'Choose a different file' : 'Choose a file'}</span></label><button onClick={() => { setToast(true); setShowUpload(false); window.setTimeout(() => setToast(false), 2800) }}>Build my schedule <ArrowRight size={14}/></button></div>}
          <div className="card-foot"><span><Check size={12}/> Keeps your priorities in mind</span><span><Clock3 size={12}/> Takes a minute</span></div>
        </div>

        <div className="glass-card schedule-card" id="schedule-preview">
          <div className="schedule-top"><div><div className="schedule-kicker">YOUR PERSONAL PLAN</div><h3>Today, in flow <span className="sun">✳</span></h3></div><div className="date-chip">THU <strong>15</strong></div></div>
          <div className="day-progress"><span>YOUR DAY</span><div><i/></div><strong>68%</strong></div>
          <div className="schedule-list">{plans.map((plan) => <div className="schedule-item" key={plan.title}><span className="time-label">{plan.time}</span><div className={`event-icon ${plan.color}`}>{plan.icon}</div><div className="event-text"><strong>{plan.title}</strong><small>{plan.detail}</small></div><Check className="event-check" size={15}/></div>)}</div>
          <div className="schedule-ai-note"><span className="note-spark"><Sparkles size={14}/></span><span><strong>Made for your energy.</strong><small>We left room to breathe between tasks.</small></span></div>
          <div className="schedule-bottom"><span><CalendarDays size={14}/> 3 of 5 plans shown</span><button onClick={() => { setToast(true); window.setTimeout(() => setToast(false), 2800) }}>View full day <ArrowRight size={14}/></button></div>
        </div>

        
        
      </section>

      <div className="bottom-fade" aria-hidden="true"/>
      <section className="below-fold landing-section how-section" id="how-it-works"><div className="section-label">LESS PLANNING. MORE LIVING.</div><h2>Your schedule should work for you.</h2><p>Drop in your timetable, tell Flowtives what matters, and let AI shape a realistic day around it.</p><div className="feature-row"><article><span className="step-number">1</span><div className="feature-icon"><FileText size={19}/></div><h3>Give it the details</h3><p>Upload your class timetable and add the things you want to make time for.</p></article><article><span className="step-number">2</span><div className="feature-icon"><Sparkles size={19}/></div><h3>Let AI connect the dots</h3><p>Flowtives builds a balanced plan with study blocks, breaks, and your life outside class.</p></article><article><span className="step-number">3</span><div className="feature-icon"><MessageCircle size={19}/></div><h3>Change plans, easily</h3><p>Tell your AI what changed. Your calendar reshuffles without the stress.</p></article></div></section>

      <section className="landing-section story-section" id="your-day" aria-label="Flowtives in real life">
        <div className="section-label">A PLAN THAT CAN FLEX</div>
        <h2>A little more room for life.</h2>
        <div className="story-carousel" id="features" aria-roledescription="carousel" aria-label="Flowtives in real life">
          <div className="story-track"
            style={{ transform: `translateX(-${slideIndex * 20}%)`, transition: slideTransition ? undefined : 'none' }}
            onTransitionEnd={handleSlideTransitionEnd}>
            {[stories[stories.length - 1], ...stories, stories[0]].map((story, index) => {
              const isClone = index === 0 || index === stories.length + 1
              const isPortrait = story.image === yourDayImage
              return (
                <article className={`story-slide${index === 2 ? ' story-slide-reversed' : ''}`} key={`${story.label}-${index}`} aria-hidden={isClone}>
                  <div className={`story-image-frame${isPortrait ? ' story-image-portrait' : ''}`}>
                    <Image src={story.image} alt={isClone ? '' : story.alt}/>
                  </div>
                  <div className="story-copy">
                    <div className="section-label">{story.label}</div>
                    <h3>{story.title}</h3>
                    <p>{story.description}</p>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
        <div className="story-controls">
          <button className="story-arrow" aria-label="Previous slide" onClick={() => manuallyNavigate(slideIndex - 1)}><ArrowLeft size={17}/></button>
          <div className="story-dots" aria-label="Choose a slide">
            {stories.map((story, index) => (
              <button key={story.label} className={`story-dot${(slideIndex - 1 + stories.length) % stories.length === index ? ' story-dot-active' : ''}`} aria-label={`Go to slide ${index + 1}: ${story.title}`} aria-current={(slideIndex - 1 + stories.length) % stories.length === index ? 'true' : undefined} onClick={() => manuallyNavigate(index + 1)}/>
            ))}
          </div>
          <button className="story-arrow" aria-label="Next slide" onClick={() => manuallyNavigate(slideIndex + 1)}><ArrowRight size={17}/></button>
        </div>
      </section>



      <section className="landing-section cta-band">
        <h2>Make time for what matters.</h2>
        <p>Start with your timetable. Make the plan your own.</p>
        <button className="primary-button" onClick={planMyDay}>Plan my day <ArrowRight size={17}/></button>
      </section>

      <footer className="landing-footer"><a className="wordmark" href="#top">Flowtives<span className="wordmark-dot">.</span></a><span>Make time for what matters.</span><nav aria-label="Footer"><a href="#how-it-works">How it works</a><a href="#your-day">Your day</a><a href="#features">Features</a></nav><span>© 2026 Flowtives</span></footer>
      {toast && <div className="toast"><span className="toast-icon"><Check size={15}/></span><span><strong>You’re on your way.</strong><small>Schedule preview is ready to explore.</small></span><button aria-label="Dismiss" onClick={() => setToast(false)}><X size={15}/></button></div>}
    </main>
  )
}