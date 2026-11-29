// Progressive enhancement only. Every part of the page works without this file.
(function () {
  "use strict";

  // 1. A copy button inside each open BibTeX block.
  if (navigator.clipboard && window.isSecureContext) {
    document.querySelectorAll("details.bib").forEach(function (details) {
      var pre = details.querySelector("pre");
      if (!pre) return;
      var button = document.createElement("button");
      button.type = "button";
      button.className = "copy";
      button.textContent = "Copy BibTeX";
      button.setAttribute("aria-live", "polite");
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(pre.textContent.trim()).then(
          function () { button.textContent = "Copied"; },
          function () { button.textContent = "Select the text to copy it"; }
        );
        setTimeout(function () { button.textContent = "Copy BibTeX"; }, 2500);
      });
      details.appendChild(button);
    });
  }

  // 2. Mark the nav link for the section currently on screen.
  if ("IntersectionObserver" in window) {
    var links = {};
    document.querySelectorAll('.site-nav ul a[href^="#"]').forEach(function (a) {
      links[a.getAttribute("href").slice(1)] = a;
    });
    var current = null;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var link = links[entry.target.id];
        if (current) current.removeAttribute("aria-current");
        current = link || null;
        if (current) current.setAttribute("aria-current", "true");
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    document.querySelectorAll("main > section[id]").forEach(function (s) { observer.observe(s); });
  }
})();
