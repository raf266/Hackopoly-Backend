// The Security Alert deck: landing on an Alert square draws one of these at random,
// on the server, like the dice. Each card is its effect, so the handler stays short:
//   coins     coins gained (or lost when negative, never more than the player has)
//   payEach   coins paid to every other player
//   skip      miss the next turn
//   bonusTime seconds added to the player's next challenge
module.exports = [
  { code: "PHISHING", title: "Phishing Email", text: "You clicked the link. Lose 100 coins.", good: false, coins: -100 },
  { code: "BOUNTY", title: "Bug Bounty", text: "You reported a bug. Gain 150 coins.", good: true, coins: 150 },
  { code: "OUTAGE", title: "Power Outage", text: "The power is out. Skip your next turn.", good: false, skip: true },
  { code: "FINE", title: "Data Breach Fine", text: "You leaked customer data. Pay 50 coins to every other player.", good: false, payEach: 50 },
  { code: "TIP", title: "Insider Tip", text: "Someone tipped you off. Your next challenge gets an extra 60 seconds.", good: true, bonusTime: 60 },
];
