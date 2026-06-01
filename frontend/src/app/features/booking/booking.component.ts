import { Component, OnInit, PLATFORM_ID, Inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { BookingService, Room } from '../../core/services/booking.service';
import { GsapService } from '../../core/services/gsap.service';

@Component({
  selector: 'app-booking',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './booking.component.html'
})
export class BookingComponent implements OnInit {
  currentStep = 1;
  rooms: Room[] = [];
  guestForm!: FormGroup;
  
  // Custom states
  isCalculating = false;
  isProcessingPayment = false;
  bookingResultId: string | null = null;
  couponError = '';
  couponSuccess = '';
  enteredCoupon = '';

  // Options
  guestOptions = [1, 2, 3, 4];
  
  minCheckInDate = '';
  minCheckOutDate = '';

  constructor(
    public bookingService: BookingService,
    private fb: FormBuilder,
    private gsapService: GsapService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.initializeDates();
  }

  ngOnInit() {
    this.bookingService.getRooms().subscribe(data => {
      this.rooms = data;
    });

    this.guestForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
      specialRequests: ['']
    });

    // Reset scroll to top
    if (isPlatformBrowser(this.platformId)) {
      this.gsapService.scrollTo(0);
    }

    // Skip directly to guest details if pre-selected on home screen
    if (this.bookingService.selectedRoom() && this.bookingService.checkIn() && this.bookingService.checkOut()) {
      this.currentStep = 3;
    }
  }

  private initializeDates() {
    const today = new Date();
    this.minCheckInDate = this.formatDate(today);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    this.minCheckOutDate = this.formatDate(tomorrow);
  }

  private formatDate(date: Date): string {
    const d = new Date(date);
    let month = '' + (d.getMonth() + 1);
    let day = '' + d.getDate();
    const year = d.getFullYear();

    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;

    return [year, month, day].join('-');
  }

  onCheckInChange() {
    const startStr = this.bookingService.checkIn();
    if (startStr) {
      const start = new Date(startStr);
      const minEnd = new Date(start);
      minEnd.setDate(minEnd.getDate() + 1);
      this.minCheckOutDate = this.formatDate(minEnd);

      // Force checkout reset if it's before the new minimum checkout date
      const endStr = this.bookingService.checkOut();
      if (endStr && new Date(endStr) <= start) {
        this.bookingService.checkOut.set(this.formatDate(minEnd));
      }
    }
  }

  nextStep() {
    if (this.currentStep === 1) {
      if (!this.bookingService.checkIn() || !this.bookingService.checkOut()) {
        alert('Please select both Check-In and Check-Out dates.');
        return;
      }
      this.currentStep = 2;
    } else if (this.currentStep === 2) {
      if (!this.bookingService.selectedRoom()) {
        alert('Please select a luxury room sanctuary.');
        return;
      }
      this.currentStep = 3;
    } else if (this.currentStep === 3) {
      if (this.guestForm.invalid) {
        // Mark all fields touched
        Object.keys(this.guestForm.controls).forEach(field => {
          const control = this.guestForm.get(field);
          control?.markAsTouched({ onlySelf: true });
        });
        return;
      }
      
      // Map form details to service properties
      this.bookingService.specialRequests.set(this.guestForm.value.specialRequests);
      
      this.currentStep = 4;
    }
    
    this.scrollToTop();
    setTimeout(() => {
      this.gsapService.refresh();
    }, 150);
  }

  prevStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
    }
    this.scrollToTop();
    setTimeout(() => {
      this.gsapService.refresh();
    }, 150);
  }

  selectRoom(room: Room) {
    this.bookingService.selectedRoom.set(room);
    // Auto adjust guest count if it exceeds room capacity
    if (this.bookingService.guestsCount() > room.capacity) {
      this.bookingService.guestsCount.set(room.capacity);
    }
  }

  applyCoupon() {
    const code = this.enteredCoupon.trim().toUpperCase();
    if (!code) return;

    if (code === 'HIMALAYAS' || code === 'WHITESTAY') {
      this.bookingService.promoCode.set(code);
      this.couponSuccess = 'Coupon applied successfully! Enjoy a 15% discount.';
      this.couponError = '';
    } else {
      this.couponError = 'Invalid promo code. Please try again.';
      this.couponSuccess = '';
    }
  }

  removeCoupon() {
    this.bookingService.promoCode.set('');
    this.enteredCoupon = '';
    this.couponSuccess = '';
    this.couponError = '';
  }

  getGuestsOptions(): number[] {
    const room = this.bookingService.selectedRoom();
    if (!room) return [1, 2];
    
    // Create an array [1, 2, ..., capacity]
    return Array.from({ length: room.capacity }, (_, i) => i + 1);
  }

  triggerCheckout() {
    this.isProcessingPayment = true;
    
    const details = {
      roomId: this.bookingService.selectedRoom()!.id,
      guestName: this.guestForm.value.name,
      guestEmail: this.guestForm.value.email,
      guestPhone: this.guestForm.value.phone,
      checkIn: this.bookingService.checkIn(),
      checkOut: this.bookingService.checkOut(),
      numGuests: this.bookingService.guestsCount(),
      specialRequests: this.bookingService.specialRequests(),
      promoCode: this.bookingService.promoCode()
    };

    // Call service to register booking and payment session
    this.bookingService.createBooking(details).subscribe({
      next: (res) => {
        // Simulated Razorpay payment opening
        setTimeout(() => {
          this.bookingResultId = res.booking?.id || 'WS-982741';
          this.isProcessingPayment = false;
          this.currentStep = 6; // Redirect to confirmation ticket
          this.scrollToTop();
          setTimeout(() => {
            this.gsapService.refresh();
          }, 150);
        }, 2500);
      },
      error: (err) => {
        console.warn('Backend server not running, proceeding with frontend simulation...');
        setTimeout(() => {
          this.bookingResultId = 'WS-SIM-' + Math.floor(100000 + Math.random() * 900000);
          this.isProcessingPayment = false;
          this.currentStep = 6;
          this.scrollToTop();
          setTimeout(() => {
            this.gsapService.refresh();
          }, 150);
        }, 2500);
      }
    });
  }

  getWhatsAppLink(): string {
    const id = this.bookingResultId || 'WS-MOCK';
    const room = this.bookingService.selectedRoom()?.name || 'Luxury Room';
    const checkIn = this.bookingService.checkIn();
    const checkOut = this.bookingService.checkOut();
    const guests = this.bookingService.guestsCount();
    
    const text = `Hello White Sea Homestay, I would like to enquire about room availability and confirm my booking reference: ${id}. Details: ${room} for ${guests} guest(s) from ${checkIn} to ${checkOut}.`;
    return `https://api.whatsapp.com/send?phone=919876543210&text=${encodeURIComponent(text)}`;
  }

  private scrollToTop() {
    if (isPlatformBrowser(this.platformId)) {
      this.gsapService.scrollTo(0);
    }
  }
}
