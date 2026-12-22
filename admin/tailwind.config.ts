/** @type {import('tailwindcss').Config} */

export default {
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./index.html"],
  theme: {
    extend: {
      colors: {
        desert: "#E9ECE6",
        "desert-green-light": "#B5CBC2",
      },
    },
  },
};
