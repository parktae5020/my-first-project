/*
  작품 목록 파일입니다. 이 파일만 고치면 카드가 바뀝니다.

  새 작품 추가하기
  1) 작품 그림을 images 폴더에 넣습니다. (가로로 긴 그림, 1200x600 권장)
  2) 아래 { 부터 }, 까지 한 묶음을 복사해 목록 맨 위에 붙여넣습니다.
  3) 따옴표 안의 글자만 바꾸고 저장한 뒤 사이트를 새로고침합니다.

  address(시작 주소)에 넣는 것
  - 웹사이트 주소가 있으면:   "https://주소"
  - 내 PC의 HTML 파일이면:   games 폴더에 넣고 "games/파일이름.html"
  - 아직 준비 중이면:         ""  (비워 두면 "준비 중" 안내가 나옵니다)
*/
const GAMES = [
  {
    name: "별빛 우주선",
    description: "작은 우주선을 타고 별 사이를 날아다녀요. 떨어지는 운석을 피하고 별을 모아 보세요. (예시)",
    image: "images/sample-space.svg",
    address: "",
  },
  {
    name: "바닷속 탐험",
    description: "잠수함을 타고 깊은 바다로 내려가요. 숨은 물고기를 찾아 도감을 채워 보세요. (예시)",
    image: "images/sample-sea.svg",
    address: "",
  },
  {
    name: "블록 쌓기",
    description: "움직이는 블록을 딱 맞춰 쌓아요. 무너지지 않게 어디까지 올릴 수 있을까요? (예시)",
    image: "images/sample-blocks.svg",
    address: "",
  },
  {
    name: "하루 할 일",
    description: "오늘 할 일을 적고 하나씩 지워요. 끝낸 일이 얼마나 되는지 한눈에 볼 수 있어요. (예시)",
    image: "images/sample-todo.svg",
    address: "",
  },
];
