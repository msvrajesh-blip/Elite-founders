
/* =========================================================
   ELITEFOUNDERS — PAGE NAVIGATION HISTORY
   ========================================================= */

(function(){

  let currentEFPage = "home";
  let handlingEFBack = false;

  // Save the initial page in browser history
  const initialState = {
    ...(history.state || {}),
    efPage: currentEFPage
  };

  history.replaceState(
    initialState,
    "",
    window.location.href
  );

  // Navigate to a new page and remember the previous page
  window.navigateEFPage = function(page){

    if(!page || typeof page !== "string") return;

    if(page === currentEFPage){
      showPage(page);
      return;
    }

    history.pushState(
      {
        ...(history.state || {}),
        efPage: page
      },
      "",
      window.location.href
    );

    currentEFPage = page;

    showPage(page);

  };

  // Handle Android and browser Back / Forward buttons
  window.addEventListener("popstate", function(event){

    const previousPage = event.state?.efPage;

    if(!previousPage) return;

    handlingEFBack = true;

    currentEFPage = previousPage;

    try{

      showPage(previousPage);

    }finally{

      handlingEFBack = false;

    }

  });

})();
