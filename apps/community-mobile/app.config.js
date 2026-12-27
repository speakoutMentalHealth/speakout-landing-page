// Unpublished auth candidate must never share the development identifier or masquerade as a store release.
module.exports=({config})=>{
  const stage=process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH==="1";
  const prod=process.env.EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH==="1";
  const profile=process.env.SPEAKOUT_BUILD_PROFILE||"development";
  const store=process.env.EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE==="1";
  if(stage&&prod)throw new Error("Staging and production authentication may not coexist.");
  if(profile==="store-release"){
    if(!prod||stage||!store)throw new Error("Store release requires mutually exclusive production authentication and explicit store mode.");
    const version=process.env.SPEAKOUT_RELEASE_VERSION;
    const android=process.env.SPEAKOUT_ANDROID_VERSION_CODE;
    const ios=process.env.SPEAKOUT_IOS_BUILD_NUMBER;
    if(!/^\d+\.\d+\.\d+$/.test(version||"")||!/^\d{1,10}$/.test(android||"")||Number(android)<1||Number(android)>2100000000||!/^\d{1,9}$/.test(ios||"")||Number(ios)<1)throw new Error("Supply valid approved store version and build numbers.");
    return {...config,name:"SpeakOut Community",slug:"speakout-community",scheme:"speakout-community",version,
      ios:{...config.ios,bundleIdentifier:"org.speakoutmentalhealth.community",buildNumber:ios},
      android:{...config.android,package:"org.speakoutmentalhealth.community",versionCode:Number(android),allowBackup:false}};
  }
  if(store)throw new Error("Store mode is unavailable in development or candidate profiles.");
  if(profile==="development"&&!prod)return config;
  if(profile!=="production-candidate"||!prod||stage)throw new Error("Production auth requires the explicit unpublished production-candidate profile.");
  return {...config,name:"SpeakOut Community (Release Candidate)",slug:"speakout-community-candidate",scheme:"speakout-community-candidate",
    ios:{...config.ios,bundleIdentifier:"org.speakoutmentalhealth.community.candidate"},
    android:{...config.android,package:"org.speakoutmentalhealth.community.candidate",allowBackup:false}};
};

