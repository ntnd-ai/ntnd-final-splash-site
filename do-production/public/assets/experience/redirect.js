(function(){
  var to=document.documentElement.getAttribute('data-redirect');
  if(!to||!/^\/[a-z0-9-]*$/.test(to))return;
  location.replace(to+location.search+location.hash);
})();
