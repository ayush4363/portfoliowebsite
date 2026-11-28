/*
 * Premium Core Script Portfolio Website
 * Ayush Upadhyay - AI & ML Engineer
 */

document.addEventListener("DOMContentLoaded", () => {
  // Initialize Lucide Icons
  try {
    lucide.createIcons();
  } catch (e) {
    console.warn("Lucide icons failed to load dynamically.", e);
  }

  // --- DESIGN CONFIG ---
  const typingStrings = [
    "AI & ML Engineer",
    "Full Stack Developer",
    "Builder",
    "Creative Problem Solver"
  ];
  
  // --- 1. PRELOADER & ENTRANCE ANIMATION ---
  const loader = document.getElementById("loader");
  const loaderBar = document.getElementById("loader-bar");
  const loaderPerc = document.getElementById("loader-perc");
  
  let loadPercentage = 0;
  const loadInterval = setInterval(() => {
    loadPercentage += Math.floor(Math.random() * 8) + 2;
    if (loadPercentage >= 100) {
      loadPercentage = 100;
      clearInterval(loadInterval);
      
      // Fade out Loader
      gsap.to(loader, {
        opacity: 0,
        duration: 0.8,
        ease: "power2.out",
        onComplete: () => {
          loader.style.display = "none";
          // Trigger Entrance Animations after loader disappears
          triggerEntranceAnimations();
          if (document.body.classList.contains("light-theme") && window.EditorialParticlePortrait) {
            window.EditorialParticlePortrait.replayAssembly();
          }
        }
      });
    }
    loaderBar.style.width = loadPercentage + "%";
    loaderPerc.textContent = loadPercentage + "%";
  }, 40);

  // --- 2. LENIS SMOOTH SCROLL & GSAP INTEGRATION ---
  const lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    direction: 'vertical',
    gestureDirection: 'vertical',
    smooth: true,
    mouseMultiplier: 1,
    smoothTouch: false,
    touchMultiplier: 2,
    infinite: false,
  });

  // Integrate Lenis with GSAP ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);

  // --- 3. CUSTOM CURSOR ---
  const cursor = document.getElementById("cursor");
  
  let mouseX = 0, mouseY = 0;
  let cursorX = 0, cursorY = 0;
  
  window.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });

  // Smooth lagging animation loop for custom cursor
  function animateCursor() {
    // Cursor Dot lag
    cursorX += (mouseX - cursorX) * 0.15;
    cursorY += (mouseY - cursorY) * 0.15;
    cursor.style.left = `${cursorX}px`;
    cursor.style.top = `${cursorY}px`;
    
    requestAnimationFrame(animateCursor);
  }
  animateCursor();

  // Handle Hover Trigger Elements
  const hoverTriggers = document.querySelectorAll(".hover-trigger");
  hoverTriggers.forEach((trigger) => {
    trigger.addEventListener("mouseenter", () => {
      document.body.classList.add("hovering");
    });
    trigger.addEventListener("mouseleave", () => {
      document.body.classList.remove("hovering");
    });
  });

  // --- 4. SCROLL PROGRESS BAR ---
  const progressBar = document.getElementById("progress-bar");
  window.addEventListener("scroll", () => {
    const windowScroll = document.documentElement.scrollTop || document.body.scrollTop;
    const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const scrolled = (windowScroll / height) * 100;
    progressBar.style.width = scrolled + "%";
  });

  // --- 5. INTERACTIVE PARTICLES CANVAS BACKGROUND ---
  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);
  
  window.addEventListener("resize", () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = [];
  const particleCount = 45;
  const maxDistance = 140;
  
  // Create Particles
  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      radius: Math.random() * 2 + 1,
      opacity: Math.random() * 0.4 + 0.1
    });
  }

  // Animation loop for canvas background
  function drawBackground() {
    ctx.clearRect(0, 0, width, height);
    
    // Draw subtle grid mesh
    const gridSize = 60;
    ctx.strokeStyle = document.body.classList.contains("light-theme") 
      ? "rgba(255, 255, 255, 0.025)" 
      : "rgba(255, 255, 255, 0.015)";
    ctx.lineWidth = 1;
    
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Draw floating particles
    particles.forEach((p) => {
      // Movement
      p.x += p.vx;
      p.y += p.vy;
      
      // Boundary collision
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;

      // Mouse Parallax Influence
      const dx = mouseX - p.x;
      const dy = mouseY - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < 200) {
        // Soft push away from mouse
        p.x -= (dx / dist) * 0.8;
        p.y -= (dy / dist) * 0.8;
      }
      
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = document.body.classList.contains("light-theme") 
        ? `rgba(255, 255, 255, ${p.opacity * 0.7})` 
        : `rgba(0, 242, 254, ${p.opacity})`;
      ctx.fill();
    });

    // Draw connection lines between nearby particles
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const pi = particles[i];
        const pj = particles[j];
        const dx = pi.x - pj.x;
        const dy = pi.y - pj.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < maxDistance) {
          const alpha = (1 - dist / maxDistance) * 0.08;
          ctx.strokeStyle = document.body.classList.contains("light-theme")
            ? `rgba(255, 255, 255, ${alpha * 0.7})`
            : `rgba(0, 242, 254, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(pi.x, pi.y);
          ctx.lineTo(pj.x, pj.y);
          ctx.stroke();
        }
      }
    }
    
    requestAnimationFrame(drawBackground);
  }
  drawBackground();

  // --- 6. HERO TYPING EFFECT ---
  const typingText = document.getElementById("typing-text");
  let stringIndex = 0;
  let charIndex = 0;
  let isDeleting = false;
  
  function type() {
    const currentString = typingStrings[stringIndex];
    if (isDeleting) {
      charIndex--;
    } else {
      charIndex++;
    }
    
    typingText.textContent = currentString.substring(0, charIndex);
    
    let typeSpeed = 80;
    if (isDeleting) typeSpeed /= 2;
    
    if (!isDeleting && charIndex === currentString.length) {
      // Pause at full word
      typeSpeed = 1800;
      isDeleting = true;
    } else if (isDeleting && charIndex === 0) {
      isDeleting = false;
      stringIndex = (stringIndex + 1) % typingStrings.length;
      typeSpeed = 400; // Pause before typing next
    }
    
    setTimeout(type, typeSpeed);
  }
  // Start typing
  setTimeout(type, 1000);

  // --- 7. MAGNETIC BUTTONS EFFECT ---
  const magneticElements = document.querySelectorAll(".btn-primary, .btn-secondary, .social-circle-btn");
  magneticElements.forEach((el) => {
    el.addEventListener("mousemove", (e) => {
      const bound = el.getBoundingClientRect();
      const x = e.clientX - bound.left - bound.width / 2;
      const y = e.clientY - bound.top - bound.height / 2;
      
      // Pull slightly towards mouse
      gsap.to(el, {
        x: x * 0.35,
        y: y * 0.35,
        duration: 0.3,
        ease: "power2.out"
      });
    });
    
    el.addEventListener("mouseleave", () => {
      // Reset position
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.5,
        ease: "elastic.out(1, 0.4)"
      });
    });
  });

  // --- 7B. HIRE ME BUTTON: FOLLOW CURSOR FOR 5 SECONDS ON HOVER ---
  const hireBtn = document.querySelector(".nav-cta-btn");
  if (hireBtn) {
    let isFollowing = false;
    let followTimer = null;
    let originCenterX = 0;
    let originCenterY = 0;

    hireBtn.addEventListener("mouseenter", () => {
      if (!isFollowing) {
        const rect = hireBtn.getBoundingClientRect();
        originCenterX = rect.left + rect.width / 2;
        originCenterY = rect.top + rect.height / 2;
        isFollowing = true;
        hireBtn.style.transition = "background 0.3s ease, color 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease";
        gsap.set(hireBtn, { zIndex: 10002, position: "relative" });
        if (cursor) cursor.style.opacity = "0";
        document.body.classList.remove("hovering");

        followTimer = setTimeout(() => {
          isFollowing = false;
          if (cursor) cursor.style.opacity = "";
          gsap.to(hireBtn, {
            x: 0,
            y: 0,
            duration: 0.6,
            ease: "elastic.out(1, 0.4)",
            overwrite: "auto",
            onComplete: () => {
              hireBtn.style.transition = "";
              gsap.set(hireBtn, { clearProps: "zIndex,position" });
            }
          });
        }, 5000);
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!isFollowing) return;
      gsap.to(hireBtn, {
        x: e.clientX - originCenterX,
        y: e.clientY - originCenterY,
        duration: 0.2,
        ease: "power2.out",
        overwrite: "auto"
      });
    });
  }

  // --- 8. 3D TILT EFFECT FOR IMAGES AND CARDS ---
  const tiltElements = document.querySelectorAll("#profile-wrap, .project-card, .skills-category-card, .achievement-card, #featured-display");
  tiltElements.forEach((el) => {
    el.addEventListener("mousemove", (e) => {
      const bound = el.getBoundingClientRect();
      const width = bound.width;
      const height = bound.height;
      const mouseX = e.clientX - bound.left;
      const mouseY = e.clientY - bound.top;
      
      // Calculate rotation ratios
      const xRotate = ((mouseY / height) - 0.5) * -12; // max 12 deg
      const yRotate = ((mouseX / width) - 0.5) * 12;
      
      gsap.to(el, {
        rotateX: xRotate,
        rotateY: yRotate,
        transformPerspective: 1000,
        ease: "power1.out",
        duration: 0.2
      });
    });
    
    el.addEventListener("mouseleave", () => {
      gsap.to(el, {
        rotateX: 0,
        rotateY: 0,
        ease: "power2.out",
        duration: 0.6
      });
    });
  });

  // --- 9. GSAP SCROLL REVEALS & TIMELINE CONTROLS ---
  function triggerEntranceAnimations() {
    // Nav entrance (starts at normal layout values, so animating FROM hidden/offset state is correct)
    gsap.from(".navbar", {
      y: -60,
      opacity: 0,
      duration: 1.2,
      ease: "power4.out"
    });

    // Hero Reveal elements sequential (starts at opacity:0 / y:40 in CSS, animate TO active state)
    gsap.to(".hero-content .gsap-reveal", {
      opacity: 1,
      y: 0,
      duration: 1.0,
      stagger: 0.15,
      ease: "power3.out"
    });
    
    gsap.to(".hero-image-area", {
      opacity: 1,
      scale: 1,
      duration: 1.5,
      ease: "power2.out"
    });
  }

  // Register ScrollTrigger triggers for other sections (starts at opacity:0 / y:40 in CSS, animate TO active state)
  const sectionsToReveal = document.querySelectorAll("section:not(.hero)");
  sectionsToReveal.forEach((sec) => {
    const reveals = sec.querySelectorAll(".gsap-reveal");
    
    gsap.to(reveals, {
      scrollTrigger: {
        trigger: sec,
        start: "top 78%",
        toggleActions: "play none none none"
      },
      opacity: 1,
      y: 0,
      duration: 0.8,
      stagger: 0.15,
      ease: "power2.out"
    });
  });

  // Navbar background change on scroll
  ScrollTrigger.create({
    start: "top -50px",
    onEnter: () => document.getElementById("navbar").classList.add("scrolled"),
    onLeaveBack: () => document.getElementById("navbar").classList.remove("scrolled")
  });

  // Connect navbar active link indicator based on visible sections
  const navLinks = document.querySelectorAll(".nav-link");
  const scrollSections = document.querySelectorAll("section");
  
  window.addEventListener("scroll", () => {
    let current = "";
    const scrollPos = window.scrollY + 100;
    
    scrollSections.forEach((section) => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.clientHeight;
      if (scrollPos >= sectionTop && scrollPos < sectionTop + sectionHeight) {
        current = section.getAttribute("id");
      }
    });
    
    navLinks.forEach((link) => {
      link.classList.remove("active");
      if (link.getAttribute("href") === `#${current}`) {
        link.classList.add("active");
      }
    });
  });

  // Animated Skills Progress Circles on view
  ScrollTrigger.create({
    trigger: "#skills",
    start: "top 70%",
    onEnter: () => {
      const skillsProgressBars = document.querySelectorAll(".progress-bar-svg");
      skillsProgressBars.forEach((bar) => {
        const pct = bar.getAttribute("data-pct");
        const radius = bar.r.baseVal.value;
        const circumference = 2 * Math.PI * radius;
        const offset = circumference - (pct / 100) * circumference;
        bar.style.strokeDashoffset = offset;
      });
    }
  });

  // Animated stats counting triggers
  const statNumbers = document.querySelectorAll(".stat-number");
  statNumbers.forEach((num) => {
    const countTo = parseInt(num.getAttribute("data-count"));
    
    ScrollTrigger.create({
      trigger: num,
      start: "top 88%",
      onEnter: () => {
        let currentCount = 0;
        const speed = Math.ceil(countTo / 50); // duration ~1s
        const counter = setInterval(() => {
          currentCount += speed;
          if (currentCount >= countTo) {
            currentCount = countTo;
            clearInterval(counter);
          }
          num.textContent = currentCount + (countTo === 2500 || countTo === 9 ? "+" : "");
        }, 20);
      }
    });
  });

  // --- 10. PROJECT DETAILED POPUP MODAL & DATABASE ---
  const projectDatabase = {
    "titanops": {
      title: "TitanOps AI — Cloud SRE & Runbook Assistant",
      category: "AI & ML",
      desc: "An enterprise-grade autonomous AI assistant engineered for Site Reliability Engineering (SRE), production incident triage, and runbook operations—grounded in technical documentation with verified page citations and structured diagnosis trees.",
      tech: ["FastAPI", "Python", "PyMuPDF", "LangChain", "ChromaDB", "Gemini"],
      code: "https://github.com/ayush2861/Mirai3semgenai",
      live: "https://titanopsai.vercel.app/",
      img: "assets/titanops_mockup.png"
    },
    "movie-streaming": {
      title: "Movie Streaming Platform",
      category: "Full Stack",
      desc: "A premium video catalog portal that mirrors modern cinematic client expectations. Implements smooth grid transitions, complex searching indexes, ambient color dynamic filters, bookmark libraries, and responsive player frames.",
      tech: ["HTML5", "CSS3 Grid", "Vanilla JS", "JSON Schema", "Backdrop Blur Filters"],
      code: "https://github.com/ayush2861/MOVIESSS",
      live: "https://ayu-movies.onrender.com/",
      img: "assets/movies_mockup.jpg"
    },
    "ayumusic": {
      title: "AYU.music Streaming Platform",
      category: "Full Stack",
      desc: "A sleek dark-mode music streaming web application featuring English and Hindi home screen suggestions, curated trending playlists, instant search, library management, and recent play tracking.",
      tech: ["HTML5", "CSS3", "JavaScript", "Audio Streaming", "Responsive UI"],
      code: "https://github.com/ayush4363",
      live: "https://ayu-music.onrender.com/",
      img: "assets/ayumusic_mockup.jpg"
    },
    "rukoji-app": {
      title: "Rukoji Android App",
      category: "Android App",
      desc: "Control your scroll, not algorithms. Rukoji is a digital-wellbeing Android application featuring active protection against adult sites and short-form reels, a 30-day focus streak tracker, 25-minute focus sessions, and real-time interception analytics.",
      tech: ["Kotlin", "Android SDK", "Accessibility Service", "Domain Filtering", "Material UI"],
      code: "https://github.com/ayush4363",
      live: "https://rukojiapp.onrender.com/",
      img: "assets/rukoji_mockup.png"
    },
    "aisecurity": {
      title: "The Possessed Butler — AI Security",
      category: "AI & ML",
      desc: "An AI agent with built-in security that reads emails, browses the web, and analyzes documents safely—detecting and blocking hidden prompt injections, malicious content, and suspicious links before they can cause harm.",
      tech: ["Python", "AI Agents", "Prompt Injection Defense", "Security Guardrails", "Web UI"],
      code: "https://github.com/ayush4363/AIsecurity",
      live: "https://a-isecurity.vercel.app/",
      img: "assets/aisecurity_mockup.jpg"
    },
    "healthcare-emergency": {
      title: "Healthcare Emergency SOS App",
      category: "Healthcare App",
      desc: "A real-time emergency response app bridging regional medical resources. Tracks hospital availability metrics (ICU beds, doctors, and blood inventories) while providing geo-positioned SOS paging channels for distressed citizens.",
      tech: ["Mobile App", "Node.js", "Express API", "MongoDB Geospatial", "Google Maps SDK"],
      code: "https://github.com/ayush2861/hospital-idea-main",
      live: "https://github.com/ayush2861/hospital-idea-main",
      img: "assets/healthcare_mockup.jpg"
    },
    "todo-app": {
      title: "Minimalist glass Todo Portal",
      category: "Interactive App",
      desc: "A minimal task assistant designed with high translucent glass borders and smooth check animations. Uses local storage interfaces to provide secure data persistence directly on the client side.",
      tech: ["HTML5 semantic tags", "CSS Glassmorphism", "Local Storage API", "Vanilla JS ES6"],
      code: "https://github.com/ayush2861/todolist",
      live: "https://todotask00.netlify.app/",
      img: "assets/todo_mockup.png"
    },
    "tictactoe": {
      title: "Minimax Game Engine (Tic Tac Toe)",
      category: "Interactive App",
      desc: "An unbeatable game board powered by a custom Minimax tree search algorithm. Calculates score branches to select the optimal grid block while maintaining high-fidelity CSS glow visual feedbacks.",
      tech: ["Minimax AI Tree", "CSS Glow Variables", "DOM Manipulation", "Asynchronous state checks"],
      code: "https://github.com/ayush2861/ticktaktoe",
      live: "https://github.com/ayush4363",
      img: "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%25%22 height=%22100%25%22><rect width=%22100%25%22 height=%22100%25%22 fill=%22%2313151a%22/><text x=%2250%25%22 y=%2250%25%22 font-size=%2224%22 fill=%22%238a2be2%22 text-anchor=%22middle%22 dominant-baseline=%22middle%22>🎮 Tic Tac Toe AI</text></svg>"
    },
    "wikiclone": {
      title: "Wikipedia Interactive Redesign",
      category: "Interactive Integration",
      desc: "A redesign of the Wikipedia search experience. Bridges standard article lookup features with live MediaWiki REST search systems, fetching details on key terms on-the-fly and wrapping them in translucent cards.",
      tech: ["MediaWiki SDK REST API", "Asynchronous Fetching", "CSS Grid systems", "CORS handling"],
      code: "https://github.com/ayush2861/wikipedia2861-main",
      live: "https://github.com/ayush4363",
      img: "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%25%22 height=%22100%25%22><rect width=%22100%25%22 height=%22100%25%22 fill=%22%2313151a%22/><text x=%2250%25%22 y=%2250%25%22 font-size=%2224%22 fill=%22%23ff007f%22 text-anchor=%22middle%22 dominant-baseline=%22middle%22>🌐 Wiki Portal Redesign</text></svg>"
    }
  };

  const modal = document.getElementById("project-modal");
  const modalClose = document.getElementById("modal-close");
  const modalImg = document.getElementById("modal-project-img");
  const modalCat = document.getElementById("modal-project-cat");
  const modalTitle = document.getElementById("modal-project-title");
  const modalDesc = document.getElementById("modal-project-desc");
  const modalTech = document.getElementById("modal-project-tech");
  const modalCodeBtn = document.getElementById("modal-project-code-btn");
  const modalLiveBtn = document.getElementById("modal-project-live-btn");
  
  const modalTriggerButtons = document.querySelectorAll("[data-modal]");
  
  modalTriggerButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const projectId = btn.getAttribute("data-modal");
      const data = projectDatabase[projectId];
      
      if (data) {
        modalImg.src = data.img;
        modalImg.alt = data.title;
        modalCat.textContent = data.category;
        modalTitle.textContent = data.title;
        modalDesc.textContent = data.desc;
        
        // Populating tech tags
        modalTech.innerHTML = "";
        data.tech.forEach((t) => {
          const span = document.createElement("span");
          span.className = "tech-tag";
          span.textContent = t;
          modalTech.appendChild(span);
        });
        
        modalCodeBtn.href = data.code;
        modalLiveBtn.href = data.live;
        
        // Open Modal
        modal.style.display = "flex";
        gsap.from(".modal-card", {
          scale: 0.85,
          opacity: 0,
          duration: 0.4,
          ease: "back.out(1.5)"
        });
        
        // Disable Lenis Scroll
        lenis.stop();
      }
    });
  });

  // Modal Close event handlers
  function closeModal() {
    gsap.to(".modal-card", {
      scale: 0.85,
      opacity: 0,
      duration: 0.3,
      ease: "power2.in",
      onComplete: () => {
        modal.style.display = "none";
        gsap.set(".modal-card", { clearProps: "transform,opacity" });
        // Re-enable Lenis Scroll
        lenis.start();
      }
    });
  }
  
  modalClose.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  // --- 11. PROJECTS FILTER & SEARCH LOGIC ---
  const projectCards = document.querySelectorAll(".project-card");
  const filterBtns = document.querySelectorAll(".filter-btn");
  const searchInput = document.getElementById("project-search");
  
  let activeFilter = "all";
  let searchQuery = "";
  
  function updateProjectsVisibility() {
    projectCards.forEach((card) => {
      const cat = card.getAttribute("data-category");
      const title = card.querySelector(".project-title").textContent.toLowerCase();
      const desc = card.querySelector(".project-desc").textContent.toLowerCase();
      const tech = card.getAttribute("data-tech").toLowerCase();
      
      const matchesFilter = activeFilter === "all" || cat === activeFilter;
      const matchesSearch = title.includes(searchQuery) || desc.includes(searchQuery) || tech.includes(searchQuery);
      
      if (matchesFilter && matchesSearch) {
        card.style.display = "flex";
        gsap.to(card, {
          scale: 1,
          opacity: 1,
          duration: 0.4,
          ease: "power2.out"
        });
      } else {
        gsap.to(card, {
          scale: 0.9,
          opacity: 0,
          duration: 0.3,
          ease: "power2.in",
          onComplete: () => {
            card.style.display = "none";
          }
        });
      }
    });
  }
  
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.getAttribute("data-filter");
      updateProjectsVisibility();
    });
  });
  
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    updateProjectsVisibility();
  });

  // --- 12. TESTIMONIALS SLIDING CAROUSEL ---
  const track = document.getElementById("testimonial-track");
  const dots = document.querySelectorAll(".carousel-dot");
  let currentIndex = 0;
  
  function slideTestimonials(index) {
    currentIndex = index;
    dots.forEach((dot) => dot.classList.remove("active"));
    dots[index].classList.add("active");
    
    // Testimonial cards are 100% width, gap is 30px
    const offset = index * -103; // ~100% + gap percentage offset
    gsap.to(track, {
      x: offset + "%",
      duration: 0.8,
      ease: "power3.out"
    });
  }
  
  dots.forEach((dot) => {
    dot.addEventListener("click", () => {
      const idx = parseInt(dot.getAttribute("data-index"));
      slideTestimonials(idx);
    });
  });
  
  // Auto Scroll Carousel every 6.5 seconds
  let carouselInterval = setInterval(() => {
    let nextIdx = (currentIndex + 1) % dots.length;
    slideTestimonials(nextIdx);
  }, 6500);
  
  track.addEventListener("mouseenter", () => clearInterval(carouselInterval));
  track.addEventListener("mouseleave", () => {
    carouselInterval = setInterval(() => {
      let nextIdx = (currentIndex + 1) % dots.length;
      slideTestimonials(nextIdx);
    }, 6500);
  });

  // --- 13. MOBILE MENU TOGGLE ANIMATION ---
  const mobileToggle = document.getElementById("mobile-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  const mobileNavLinks = document.querySelectorAll(".mobile-nav-link");
  
  mobileToggle.addEventListener("click", () => {
    mobileToggle.classList.toggle("active");
    mobileNav.classList.toggle("active");
  });
  
  mobileNavLinks.forEach((link) => {
    link.addEventListener("click", () => {
      mobileToggle.classList.remove("active");
      mobileNav.classList.remove("active");
    });
  });

  // --- 14. CONTACT FORM VALIDATION & DUMMY ACTION ---
  const contactForm = document.getElementById("contact-form");
  const formFeedback = document.getElementById("form-message-feedback");
  const submitBtn = document.getElementById("form-submit-btn");
  
  contactForm.addEventListener("submit", (e) => {
    e.preventDefault();
    
    // Change Button state
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>Transmitting...</span><svg class="btn-spinner animate-spin" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
    
    const name = document.getElementById("form-name").value.trim();
    const email = document.getElementById("form-email").value.trim();
    const subject = document.getElementById("form-subject").value.trim();
    const message = document.getElementById("form-message").value.trim();

    // TO RECEIVE REAL EMAILS DIRECTLY TO YOUR INBOX:
    // 1. Go to https://formspree.io and register for a free account.
    // 2. Create a form and copy your Formspree ID (looks like 'xqrpyodv').
    // 3. Paste your ID string into the variable below:
    const FORMSPREE_ID = "mvzjybae"; // e.g., "xqrpyodv"

    if (FORMSPREE_ID) {
      // Real Email Submission via fetch
      fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, subject, message })
      })
      .then(res => {
        if (res.ok) {
          showFeedback("success", "Transmission successful. I will review and reply within 12 standard hours.");
          contactForm.reset();
        } else {
          showFeedback("error", "Failed to transmit message. Please verify your connection.");
        }
      })
      .catch(err => {
        showFeedback("error", "Error connecting to transmission gateway.");
        console.error(err);
      })
      .finally(() => {
        resetSubmitButton();
      });
    } else {
      // Mock Demo Simulation (Default)
      setTimeout(() => {
        if (name && email) {
          showFeedback("success", "Demo submission successful! (Set your Formspree ID in main.js to receive real emails.)");
          contactForm.reset();
        } else {
          showFeedback("error", "Error packaging transmission data. Please verify all inputs.");
        }
        resetSubmitButton();
      }, 1500);
    }
  });

  function showFeedback(type, text) {
    formFeedback.style.display = "block";
    formFeedback.className = `form-feedback ${type}`;
    formFeedback.textContent = text;
    
    // Hide feedback after 5s
    setTimeout(() => {
      formFeedback.style.display = "none";
    }, 5000);
  }

  function resetSubmitButton() {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Send Message</span><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-send"><line x1="22" x2="11" y1="2" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
  }

  // --- 15. THEME TOGGLE (DARK/LIGHT LUXURY MODE) ---
  const themeToggleBtn = document.getElementById("theme-toggle");
  themeToggleBtn.addEventListener("click", () => {
    document.body.classList.toggle("light-theme");
    const isLight = document.body.classList.contains("light-theme");
    
    // Smooth fade variables shift
    gsap.to("body", {
      backgroundColor: isLight ? "#000000" : "#050505",
      color: "#ffffff",
      duration: 0.5
    });

    if (isLight) {
      if (window.SymbioteLiquid) {
        window.SymbioteLiquid.start();
      }
      if (window.EditorialParticlePortrait) {
        window.EditorialParticlePortrait.start();
      }
      gsap.fromTo(".editorial-hero-backdrop span",
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, stagger: 0.1, ease: "power3.out" }
      );
    } else {
      if (window.SymbioteLiquid) {
        window.SymbioteLiquid.stop();
      }
      if (window.EditorialParticlePortrait) {
        window.EditorialParticlePortrait.stop();
      }
    }
    
    // Change icon inside toggle
    themeToggleBtn.innerHTML = isLight 
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M22 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>` 
      : `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-moon"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
  });

  // --- 16. COPYRIGHT DYNAMIC YEAR ---
  const yearSpan = document.getElementById("copyright-year");
  const currentYear = new Date().getFullYear();
  yearSpan.textContent = currentYear;

  // --- 17. BACK TO TOP BUTTON ---
  const backToTopBtn = document.getElementById("back-to-top");
  window.addEventListener("scroll", () => {
    if (window.scrollY > 500) {
      gsap.to(backToTopBtn, { scale: 1, opacity: 1, duration: 0.3, ease: "power2.out" });
    } else {
      gsap.to(backToTopBtn, { scale: 0, opacity: 0, duration: 0.2, ease: "power2.in" });
    }
  });

  backToTopBtn.addEventListener("click", () => {
    lenis.scrollTo('#home');
  });
  
});
