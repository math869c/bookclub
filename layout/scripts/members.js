(() => {
  const carousel = document.querySelector(".member-carousel");

  if (!carousel) return;

  const stage = carousel.querySelector(".member-stage");
  const slides = Array.from(
    carousel.querySelectorAll(".member-slide")
  );

  const previousButton = carousel.querySelector(
    ".member-arrow-prev"
  );

  const nextButton = carousel.querySelector(
    ".member-arrow-next"
  );

  const count = carousel.querySelector(".member-count");

  let activeIndex = 0;
  let touchStartX = null;
  let suppressClickUntil = 0;

  function wrapIndex(index) {
    return (index + slides.length) % slides.length;
  }

  function showMember(newIndex) {
    activeIndex = wrapIndex(newIndex);

    slides.forEach(function (slide, index) {
      const distance = wrapIndex(index - activeIndex);

      slide.classList.remove(
        "is-active",
        "is-prev",
        "is-next",
        "is-hidden"
      );

      let position = "hidden";

      if (distance === 0) {
        position = "active";
      } else if (distance === 1) {
        position = "next";
      } else if (distance === slides.length - 1) {
        position = "prev";
      }

      slide.classList.add("is-" + position);

      const isHidden = position === "hidden";
      const isActive = position === "active";
      const isSideCard =
        position === "prev" || position === "next";

      slide.setAttribute(
        "aria-hidden",
        isHidden ? "true" : "false"
      );

      /*
       * The left and right cards can be selected using
       * the keyboard. The hidden cards cannot receive focus.
       */
      slide.tabIndex = isSideCard ? 0 : -1;

      slide.querySelectorAll("a").forEach(function (link) {
        link.tabIndex = isActive ? 0 : -1;
      });
    });

    const activeSlide = slides[activeIndex];
    const memberName =
      activeSlide.dataset.memberName || "";

    count.textContent =
      memberName +
      " — " +
      (activeIndex + 1) +
      " af " +
      slides.length;
  }

  slides.forEach(function (slide, index) {
    slide.addEventListener("click", function (event) {
      /*
       * Prevent the click generated immediately after
       * a swipe from changing the person again.
       */
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        return;
      }

      /*
       * Links work normally when this is the centred card.
       * Clicking a side card moves it into the centre.
       */
      if (index !== activeIndex) {
        event.preventDefault();
        showMember(index);
      }
    });

    slide.addEventListener("keydown", function (event) {
      if (
        index !== activeIndex &&
        (event.key === "Enter" || event.key === " ")
      ) {
        event.preventDefault();
        showMember(index);
      }
    });
  });

  previousButton.addEventListener("click", function () {
    showMember(activeIndex - 1);
  });

  nextButton.addEventListener("click", function () {
    showMember(activeIndex + 1);
  });

  carousel.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showMember(activeIndex - 1);
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      showMember(activeIndex + 1);
    }
  });

  /*
   * Swipe support for phones and tablets.
   */
  stage.addEventListener(
    "touchstart",
    function (event) {
      touchStartX = event.changedTouches[0].clientX;
    },
    { passive: true }
  );

  stage.addEventListener(
    "touchend",
    function (event) {
      if (touchStartX === null) return;

      const touchEndX = event.changedTouches[0].clientX;
      const difference = touchEndX - touchStartX;

      touchStartX = null;

      if (Math.abs(difference) < 45) return;

      suppressClickUntil = Date.now() + 400;

      if (difference < 0) {
        showMember(activeIndex + 1);
      } else {
        showMember(activeIndex - 1);
      }
    },
    { passive: true }
  );

  showMember(0);
})();
