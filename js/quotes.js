/* ============================================================
   quotes.js — Daily motivational quotes
   ============================================================ */
'use strict';

const Quotes = (() => {
  const list = [
    "The secret of getting ahead is getting started. — Mark Twain",
    "Focus on being productive instead of busy. — Tim Ferriss",
    "It's not about having time. It's about making time.",
    "Small steps every day lead to big results.",
    "Done is better than perfect. — Sheryl Sandberg",
    "Your habits will carry you further than your motivation.",
    "The only bad workout is the one that didn't happen.",
    "Discipline is choosing between what you want now and what you want most.",
    "Every action you take is a vote for the type of person you wish to become.",
    "Success is the sum of small efforts, repeated day in and day out. — Robert Collier",
    "You don't rise to the level of your goals. You fall to the level of your systems. — James Clear",
    "An investment in knowledge pays the best interest. — Benjamin Franklin",
    "Push yourself, because no one else is going to do it for you.",
    "Great things never come from comfort zones.",
    "Dream big. Start small. Act now.",
    "The future depends on what you do today. — Mahatma Gandhi",
    "Believe you can and you're halfway there. — Theodore Roosevelt",
    "Either you run the day, or the day runs you. — Jim Rohn",
    "Don't watch the clock; do what it does. Keep going. — Sam Levenson",
    "The harder you work for something, the greater you'll feel when you achieve it.",
    "Don't stop when you're tired. Stop when you're done.",
    "Wake up with determination. Go to bed with satisfaction.",
    "Do something today that your future self will thank you for.",
    "Little things make big days.",
    "It always seems impossible until it's done. — Nelson Mandela",
    "Success doesn't come from what you do occasionally. It comes from what you do consistently.",
    "Be stronger than your strongest excuse.",
    "You are one decision away from a totally different life.",
    "Strive for progress, not perfection.",
    "Your only limit is your mind.",
  ];

  function getDaily() {
    const idx = Math.floor(Date.now() / 86400000) % list.length;
    return list[idx];
  }

  function getRandom() {
    return list[Math.floor(Math.random() * list.length)];
  }

  return { getDaily, getRandom };
})();
