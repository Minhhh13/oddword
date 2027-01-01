// Shared by the room server and the browser. Keep the codes stable so that
// each player can read the same chat history in either language.
globalThis.quickPhrases = Object.freeze({
  ready: ["I'm ready!", 'Sẵn sàng!'],
  wait: ['Wait a sec', 'Chờ chút nhé'],
  go: ["Let's go!", 'Bắt đầu thôi!'],
  hello: ['Hey everyone!', 'Chào cả nhà!'],
  again: ['One more?', 'Ván nữa nhé?'],
  gg: ['Good game!', 'Ván này hay quá!'],
  agree: ['I agree', 'Mình đồng ý'],
  doubt: ['Not convinced', 'Chưa thuyết phục'],
  why: ['Why?', 'Sao vậy?'],
  vote: ["Let's vote", 'Bỏ phiếu thôi'],
  skip: ["Let's skip", 'Bỏ qua nhé'],
  nice: ['Nice one!', 'Hay đấy!'],
  suspect: ["That's suspicious", 'Đáng nghi đấy'],
  defend: ["It's not me!", 'Không phải mình!'],
  explain: ['Tell me more', 'Nói thêm đi'],
  sorry: ['My bad!', 'Lỗi mình!'],
  team: ['Good team!', 'Đội này ổn!'],
  swap: ['Change the team', 'Đổi đội đi'],
})
