/* 只有微信明确报告看完才发奖。一次展示只允许一个等待者。 */
(function(C){
  'use strict';
  class Ads {
    constructor(api,config={}){
      this.api=api;this.config=config;this.busy=false;this.lastBreak=Date.now();
    }
    get enabled(){return !!(this.config.rewarded&&this.api?.createRewardedVideoAd);}
    async watch(){
      if(!this.enabled||this.busy)return false;
      this.busy=true;
      try{
        const ad=this.video??=this.api.createRewardedVideoAd({adUnitId:this.config.rewarded});
        return await new Promise(resolve=>{
          let done=false;
          const finish=value=>{
            if(done)return;
            done=true;ad.offClose(close);ad.offError(error);resolve(value);
          };
          const close=result=>finish(result?.isEnded===true),error=()=>finish(false);
          ad.onClose(close);ad.onError(error);
          Promise.resolve().then(()=>ad.show()).catch(async()=>{
            if(done)return;
            await ad.load();if(!done)await ad.show();
          }).catch(error);
        });
      }catch{return false;}
      finally{this.busy=false;this.lastBreak=Date.now();}
    }
    async intermission(){
      if(!this.config.interstitial||!this.api?.createInterstitialAd||this.busy||Date.now()-this.lastBreak<300000)return;
      this.lastBreak=Date.now();
      try{
        if(!this.inter){
          this.inter=this.api.createInterstitialAd({adUnitId:this.config.interstitial});
          this.inter.onError(()=>{});
        }
        await this.inter.show();
      }catch{} // 结算和再开不等待广告库存
    }
  }
  C.Ads=Ads;
})(globalThis.Changban);
