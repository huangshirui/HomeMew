import { currentFamilyStore,familiesStore,loadFamilies,refreshFamilyState } from '../../stores/index';
import { ensureRuntimeReady } from '../../services/runtime-bootstrap';
import { readStartupPreview, subscribeStartupPreviewInvalidation } from '../../services/startup-preview';

Page({
  data:{
    familyName:'家庭信息',familyAvatar:null as string|null,familyCount:0,
    loadError:false,contextReady:false,startupPreview:false,
    groups:[
      {key:'plans',title:'计划与成长',items:[
        {key:'activity',title:'活动',icon:'🗓️',path:'/pages/domains/list?kind=activities'},
        {key:'goal',title:'目标',icon:'🎯',path:'/pages/domains/list?kind=goals'},
        {key:'habit',title:'习惯',icon:'🌱',path:'/pages/domains/list?kind=habits'},
      ]},
      {key:'health',title:'健康与运动',items:[
        {key:'health',title:'健康',icon:'💚',path:'/pages/health/health'},
        {key:'football',title:'足球比赛',icon:'⚽',path:'/pages/football/list'},
      ]},
      {key:'life',title:'家庭生活',items:[
        {key:'days',title:'日子',icon:'⏳',path:'/pages/days/list'},
        {key:'anniversary',title:'纪念日',icon:'🎁',path:'/pages/domains/list?kind=anniversaries'},
        {key:'wish',title:'许愿池',icon:'⭐',path:'/pages/wishes/list'},
      ]},
      {key:'management',title:'家庭管理',items:[
        {key:'family',title:'加入家庭',icon:'🏡',path:'/pages/family/detail'},
        {key:'setting',title:'设置',icon:'⚙️',path:'/pages/settings/settings'},
        {key:'about',title:'关于',icon:'🐱',path:'/pages/about/about'},
      ]},
    ],
  },
  onShow():void{
    this.getTabBar()?.setData({selected:3});
    const cached = !this.data.contextReady && !currentFamilyStore.value ? readStartupPreview() : null;
    if (cached) this.setData({startupPreview:true,familyName:cached.family.name,familyAvatar:cached.family.avatarUrl,familyCount:cached.familyCount});
    else this.showStores();
    void this.loadData();
  },
  async loadData():Promise<void>{
    this.setData({loadError:false});
    const unsubscribe = this.data.startupPreview ? subscribeStartupPreviewInvalidation(() => {
      this.setData({startupPreview:false,familyName:'家庭信息暂不可用',familyAvatar:null,familyCount:0});
    }) : undefined;
    try{
      await ensureRuntimeReady();
      const families=await loadFamilies();
      refreshFamilyState(families);
      this.setData({contextReady:true,startupPreview:false});
      this.showStores();
    }catch{
      const wasPreview = this.data.startupPreview;
      this.setData({loadError:true,startupPreview:false});
      if(wasPreview) this.setData({familyName:'家庭信息暂不可用',familyAvatar:null,familyCount:0});
      else this.showStores();
    }finally{unsubscribe?.();}
  },
  showStores():void{
    const family=currentFamilyStore.value;
    this.setData({familyName:family?.name||(this.data.contextReady&&!this.data.loadError?'尚未加入家庭':'家庭信息暂不可用'),familyAvatar:family?.avatarUrl||null,
      familyCount:familiesStore.value.length});
  },
  onNav(e:WechatMiniprogram.TouchEvent):void{
    if(this.data.startupPreview && e.currentTarget.dataset.key!=='about') return;
    if(e.currentTarget.dataset.key==='family'){
      wx.navigateTo({url:'/pages/family/detail'});
      return;
    }
    const path=String(e.currentTarget.dataset.path||'');
    if(path.startsWith('/pages/'))wx.navigateTo({url:path});
  },
});
