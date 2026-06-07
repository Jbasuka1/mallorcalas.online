module.exports = {
  content: ["./*.html", "./js/**/*.js"],
  darkMode: ["selector", "[data-theme='dark']"],
  theme: {
    extend: {
      colors: {
        "on-primary-fixed": "#001d34", "primary-fixed-dim": "#9acbff",
        "on-tertiary-container": "#fbfbe2", "error": "#ba1a1a",
        "surface-bright": "#f8f9fa", "surface-tint": "#00629e",
        "on-error-container": "#93000a", "tertiary-container": "#737460",
        "on-secondary": "#ffffff", "on-primary": "#ffffff",
        "on-secondary-fixed": "#00201d", "secondary-container": "#5ef6e6",
        "surface-variant": "#e1e3e4", "on-secondary-container": "#006f66",
        "on-background": "#191c1d", "surface-container-highest": "#e1e3e4",
        "outline-variant": "#c0c7d2", "on-tertiary": "#ffffff",
        "on-surface": "#191c1d", "primary-container": "#0077be",
        "secondary-fixed": "#61f9e9", "inverse-surface": "#2e3132",
        "error-container": "#ffdad6", "surface-dim": "#d9dadb",
        "on-surface-variant": "#404751", "surface-container-high": "#e7e8e9",
        "surface-container-lowest": "#fcf8f0", "surface-container": "#edeeef",
        "background": "#f8f9fa", "primary": "#005e97", "on-error": "#ffffff",
        "on-primary-container": "#f7f9ff", "secondary": "#006a62",
        "inverse-primary": "#9acbff", "outline": "#707882",
        "primary-fixed": "#cfe5ff", "surface": "#f8f9fa",
        "secondary-fixed-dim": "#3adccc", "surface-container-low": "#f3f4f5",
        "inverse-on-surface": "#f0f1f2", "tertiary": "#5a5c49"
      },
      fontFamily: { headline: ["Plus Jakarta Sans"], body: ["Manrope"], label: ["Manrope"] },
      borderRadius: { DEFAULT: "0.25rem", lg: "1rem", xl: "1.25rem", full: "9999px" }
    }
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries')
  ]
}
