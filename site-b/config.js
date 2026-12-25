// Public defaults for Site B. The student site is on a different loopback host
// during local checks, so the "Open the student site" button stays cross-origin.
(function () {
  const host = window.location.hostname;
  window.OPENCALL_CONFIG = Object.freeze({
    studentUrl: host === "localhost"
      ? "http://127.0.0.1:8080/"
      : host === "127.0.0.1"
        ? "http://localhost:8080/"
        : "https://pmg65247.github.io/opencall-relay/",
  });
})();
