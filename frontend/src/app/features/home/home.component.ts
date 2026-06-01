import { Component, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit, PLATFORM_ID, Inject, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { BookingService, Room } from '../../core/services/booking.service';
import { GsapService } from '../../core/services/gsap.service';
import { MagneticDirective } from '../../shared/directives/magnetic.directive';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule, MagneticDirective],
  templateUrl: './home.component.html',
  styles: [`
    /* Custom handwriting draw animation */
    @keyframes drawPath {
      to {
        stroke-dashoffset: 0;
      }
    }
    .sig-path {
      stroke-dasharray: 600;
      stroke-dashoffset: 600;
    }
    .animate-sig .sig-path {
      animation: drawPath 2.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    /* Infinite scrolling gallery strip */
    @keyframes scrollGallery {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
    .animate-gallery-loop {
      animation: scrollGallery 45s linear infinite;
    }
    .animate-gallery-loop:hover {
      animation-play-state: paused;
    }

    /* Horizontal line sweep */
    .line-sweep {
      width: 0%;
      transition: width 1.5s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .animate-sweep .line-sweep {
      width: 100%;
    }
  `]
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  rooms: Room[] = [];
  selectedLightboxImage: string | null = null;
  activeTestimonial = 0;
  
  // Custom travel trail spots
  attractions = [
    { name: 'Dowhill Pine Forest', desc: 'Mysterious, misty hiking trails surrounded by towering cryptomeria trees.', time: '5 mins away' },
    { name: 'Margaret\'s Hope Tea Garden', desc: 'Lush green valley estates producing some of the world\'s finest Darjeeling tea.', time: '15 mins away' },
    { name: 'Darjeeling Himalayan Toy Train', desc: 'A UNESCO World Heritage steam engine winding through nearby Kurseong station.', time: '10 mins away' },
    { name: 'Eagle\'s Craig Viewpoint', desc: 'Spectacular panoramic sunset views over the southern plains and mountains.', time: '12 mins away' }
  ];

  testimonials = [
    { name: 'Aarav Mehta', loc: 'Mumbai', text: 'Staying at White Sea was a dream. Waking up to the mist flowing into the pine trees right from the balcony was therapeutic. The hospitality felt like family.', stars: 5, avatar: 'assets/images/host.jpg' },
    { name: 'Sarah Jenkins', loc: 'United Kingdom', text: 'Absolute luxury in the lap of nature. The room design was gorgeous, the home-cooked local thali was delicious, and the hosts guide map helped me explore trails tourists never see.', stars: 5, avatar: 'assets/images/host.jpg' },
    { name: 'Rohit & Neha', loc: 'Delhi', text: 'Cozy fireplace, warm hospitality, and pure silence except for the wind. The Misty Attic room is perfect for couples. We will definitely come back!', stars: 5, avatar: 'assets/images/host.jpg' }
  ];

  galleryImages = [
    'assets/images/rooms/pine-suite-1.jpg',
    'assets/images/rooms/pine-suite-2.jpg',
    'assets/images/rooms/attic-1.jpg',
    'assets/images/rooms/attic-2.jpg',
    'assets/images/rooms/cottage-1.jpg',
    'assets/images/rooms/cottage-2.jpg',
    'assets/images/experiences/forest.jpg',
    'assets/images/experiences/tea-gardens.jpg',
    'assets/images/experiences/train.jpg'
  ];

  @ViewChild('aboutSection') aboutSection!: ElementRef<HTMLDivElement>;
  @ViewChild('hostSection') hostSection!: ElementRef<HTMLDivElement>;
  @ViewChild('roomsSection') roomsSection!: ElementRef<HTMLDivElement>;
  @ViewChild('attractionsSection') attractionsSection!: ElementRef<HTMLDivElement>;

  constructor(
    private bookingService: BookingService,
    private gsapService: GsapService,
    private router: Router,
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: Object,
    private ngZone: NgZone
  ) {}

  ngOnInit() {
    this.bookingService.getRooms().subscribe(data => {
      this.rooms = data;
    });

    // Auto-rotate reviews
    setInterval(() => {
      this.activeTestimonial = (this.activeTestimonial + 1) % this.testimonials.length;
    }, 6000);
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.ngZone.runOutsideAngular(() => {
        this.initScrollAnimations();
      });

      // Handle fragment scrolling when arriving from other pages
      this.route.fragment.subscribe(frag => {
        if (frag) {
          setTimeout(() => {
            const el = document.getElementById(frag);
            if (el) {
              this.gsapService.scrollTo(el, -40);
            }
          }, 300);
        }
      });
    }
  }

  private initScrollAnimations() {
    const gsap = this.gsapService.gsapInstance;
    const ScrollTrigger = this.gsapService.scrollTriggerInstance;

    // 1. Hero text parallax & fadeout on scroll
    gsap.to('.hero-content', {
      scrollTrigger: {
        trigger: '.hero-trigger',
        start: 'top top',
        end: 'bottom top',
        scrub: true
      },
      y: -80,
      opacity: 0,
      ease: 'none'
    });

    // 2. About section reveal
    gsap.fromTo('.about-reveal', 
      { opacity: 0, y: 50 },
      {
        opacity: 1,
        y: 0,
        duration: 1.2,
        ease: 'power3.out',
        stagger: 0.15,
        scrollTrigger: {
          trigger: this.aboutSection.nativeElement,
          start: 'top 80%'
        }
      }
    );

    // 3. Meet the Host signature draw triggers
    ScrollTrigger.create({
      trigger: this.hostSection.nativeElement,
      start: 'top 65%',
      onEnter: () => {
        this.hostSection.nativeElement.classList.add('animate-sig');
        this.hostSection.nativeElement.classList.add('animate-sweep');
      }
    });

    // 4. Parallax elements
    const parallaxImages = document.querySelectorAll('.parallax-img');
    parallaxImages.forEach(img => {
      this.gsapService.setParallax(img as HTMLElement, -120);
    });

    // 5. Attractions path reveal
    gsap.fromTo('.attraction-item', 
      { opacity: 0, x: -30 },
      {
        opacity: 1,
        x: 0,
        stagger: 0.2,
        duration: 1.0,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: this.attractionsSection.nativeElement,
          start: 'top 75%'
        }
      }
    );
  }

  bookRoom(room: Room) {
    this.bookingService.resetWizard();
    this.bookingService.selectedRoom.set(room);
    this.router.navigate(['/book']);
  }

  openLightbox(img: string) {
    this.selectedLightboxImage = img;
  }

  closeLightbox() {
    this.selectedLightboxImage = null;
  }

  scrollToSection(sectionId: string) {
    const el = document.getElementById(sectionId);
    if (el) {
      this.gsapService.scrollTo(el, -40);
    }
  }

  ngOnDestroy() {
    // ScrollTrigger will be cleaned up globally by GsapService
  }
}
