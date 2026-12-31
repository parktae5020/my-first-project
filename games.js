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
    name: "밤도시 드리프트",
    description: "밤 도시와 해안도로, 산길을 달리는 3D 레이싱이에요. 드리프트로 게이지를 채우고 부스터로 앞질러 보세요. 차 6종을 고를 수 있어요.",
    image: "images/night-drift.jpg",
    address: "games/night-drift/index.html",
  },
  {
    name: "독서 책장",
    description: "읽은 책을 두께만큼 책장에 꽂고, 꺼내서 펼치면 별점과 독후감이 나와요. 회원가입하면 휴대폰과 컴퓨터에서 같은 책장을 볼 수 있어요.",
    image: "images/reading-shelf.svg",
    address: "games/reading-shelf/index.html",
  },
  {
    name: "TAEYOUNG GUN",
    description: "총을 고르고 발판을 뛰어다니며 상대를 맞혀 떨어뜨려요. 키보드 하나로 친구와 2~4명이 함께 겨뤄 보세요. (PC용)",
    image: "images/taeyoung-gun.jpg",
    address: "games/taeyoung-gun/index.html",
  },
  {
    name: "화살표 게임",
    description: "얽혀 있는 화살표를 하나씩 밖으로 내보내요. 막힌 화살표를 누르면 하트가 줄어요. 5스테이지까지 얼마나 빨리 깰 수 있을까요?",
    image: "images/arrow-puzzle.svg",
    address: "games/arrow-puzzle.html",
  },
];
