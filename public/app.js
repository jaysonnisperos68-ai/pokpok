function logoutAccount() {
  socket.emit('logout');
  localStorage.removeItem('savedAuth');
  currentUser = null;
  activeTarget = 'global';
  messagesArea.innerHTML = '';
  onlineUsersList.innerHTML = '';
  emailInput.value = '';
  passwordInput.value = '';
  nameInput.value = '';
  authError.textContent = '';
  loginOverlay.style.display = 'flex';
}
