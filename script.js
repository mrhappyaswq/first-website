// Toggle image tilt effect globally
const enableImgTilt = false;

// Set current year in footer
document.getElementById('year').textContent = new Date().getFullYear();

// Initialize each carousel independently
document.querySelectorAll('.carousel').forEach(carousel => {
  const images = carousel.querySelectorAll('.carousel-images img');
  const prevBtn = carousel.querySelector('.prev');
  const nextBtn = carousel.querySelector('.next');
  const dotsContainer = carousel.querySelector('.carousel-dots');
  let current = 0;
  let mouseOverCarousel = false;

  // Create dots
  images.forEach((_, index) => {
    const dot = document.createElement('span');
    if (index === 0) dot.classList.add('active');
    dot.addEventListener('click', () => {
      current = index;
      showImage(current);
      updateDots();
    });
    dotsContainer.appendChild(dot);
  });

  function showImage(index) {
    images.forEach(img => img.classList.remove('active'));
    images[index].classList.add('active');
  }

  function updateDots() {
    const dots = dotsContainer.querySelectorAll('span');
    dots.forEach(dot => dot.classList.remove('active'));
    dots[current].classList.add('active');
  }

  nextBtn.addEventListener('click', () => {
    current = (current + 1) % images.length;
    showImage(current);
    updateDots();
  });

  prevBtn.addEventListener('click', () => {
    current = (current - 1 + images.length) % images.length;
    showImage(current);
    updateDots();
  });

  showImage(current);

  // Track whether mouse is over the carousel
  carousel.addEventListener('mouseenter', () => {
    mouseOverCarousel = true;
  });

  document.addEventListener('mousemove', (e) => {
    if (!enableImgTilt) return;

    const activeImg = carousel.querySelector('.carousel-images img.active');
    if (!activeImg) return;

    if (mouseOverCarousel) {
      activeImg.style.transform = 'rotateX(0deg) rotateY(0deg) scale(1.06) translateZ(30px)';
      activeImg.style.filter = 'drop-shadow(0px 8px 16px rgba(0,0,0,0.4))';
    } else {
      const rect = activeImg.getBoundingClientRect();
      const imgCenterX = rect.left + rect.width / 2;
      const imgCenterY = rect.top + rect.height / 2;

      const dx = e.clientX - imgCenterX;
      const dy = e.clientY - imgCenterY;

      const maxDist = 600;
      const rotateY =  (dx / maxDist) * 25;
      const rotateX = -(dy / maxDist) * 25;

      // Shadow goes opposite to mouse direction, gets stronger with distance
      const distance = Math.sqrt(dx * dx + dy * dy);
      const shadowStrength = Math.min(distance / maxDist, 1);
      const shadowX = -(dx / maxDist) * 20 * shadowStrength;
      const shadowY = -(dy / maxDist) * 20 * shadowStrength;
      const shadowBlur = 8 + shadowStrength * 20;
      const shadowOpacity = 0.2 + shadowStrength * 0.4;

      activeImg.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1)`;
      activeImg.style.filter = `drop-shadow(${shadowX}px ${shadowY}px ${shadowBlur}px rgba(0,0,0,${shadowOpacity}))`;
    }
  });

  carousel.addEventListener('mouseleave', () => {
    mouseOverCarousel = false;
    const activeImg = carousel.querySelector('.carousel-images img.active');
    if (activeImg) {
      activeImg.style.transform = 'rotateX(0deg) rotateY(0deg) scale(1)';
      activeImg.style.filter = 'drop-shadow(0px 4px 8px rgba(0,0,0,0.2))';
    }
  });
});
