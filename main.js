const videoContainer = document.getElementById('video-container');
const chatContainer = document.getElementById('messages');
const chatInput = document.getElementById('chat-input');

let localStream;
let peers = {};
let myId;

const ws = new WebSocket(`wss://${window.location.host}`);

ws.onmessage = async (message) => {
  const data = JSON.parse(message.data);
  if(data.type === 'init') {
    myId = data.userId;
    await startLocalVideo();
  } else if(data.type === 'new-user') {
    createPeer(data.userId, true);
  } else if(data.type === 'offer') {
    await handleOffer(data);
  } else if(data.type === 'answer') {
    await handleAnswer(data);
  } else if(data.type === 'candidate') {
    await handleCandidate(data);
  } else if(data.type === 'user-disconnected') {
    removePeer(data.userId);
  } else if(data.type === 'chat') {
    appendMessage(data.userId, data.message);
  }
};

async function startLocalVideo() {
  localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  const video = document.createElement('video');
  video.srcObject = localStream;
  video.autoplay = true;
  video.muted = true;
  videoContainer.appendChild(video);
}

function createPeer(userId, isOffer) {
  const peer = new RTCPeerConnection();
  peers[userId] = peer;

  localStream.getTracks().forEach(track => peer.addTrack(track, localStream));

  peer.onicecandidate = event => {
    if(event.candidate) {
      ws.send(JSON.stringify({ type:'candidate', target:userId, candidate:event.candidate }));
    }
  };

  peer.ontrack = event => {
    const video = document.createElement('video');
    video.srcObject = event.streams[0];
    video.autoplay = true;
    videoContainer.appendChild(video);
  };

  if(isOffer) {
    peer.createOffer().then(offer => peer.setLocalDescription(offer))
        .then(() => ws.send(JSON.stringify({ type:'offer', target:userId, offer:peer.localDescription })));
  }
}

async function handleOffer(data) {
  createPeer(data.userId, false);
  const peer = peers[data.userId];
  await peer.setRemoteDescription(new RTCSessionDescription(data.offer));
  const answer = await peer.createAnswer();
  await peer.setLocalDescription(answer);
  ws.send(JSON.stringify({ type:'answer', target:data.userId, answer:peer.localDescription }));
}

async function handleAnswer(data) {
  const peer = peers[data.userId];
  await peer.setRemoteDescription(new RTCSessionDescription(data.answer));
}

async function handleCandidate(data) {
  const peer = peers[data.userId];
  await peer.addIceCandidate(new RTCIceCandidate(data.candidate));
}

function removePeer(userId) {
  const peer = peers[userId];
  if(peer) peer.close();
  delete peers[userId];
}

chatInput.addEventListener('keypress', e => {
  if(e.key === 'Enter' && chatInput.value.trim() !== '') {
    ws.send(JSON.stringify({ type:'chat', userId:myId, message:chatInput.value.trim() }));
    chatInput.value = '';
  }
});

function appendMessage(userId, msg) {
  const div = document.createElement('div');
  div.textContent = (userId===myId?'Me':userId)+': '+msg;
  chatContainer.appendChild(div);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}