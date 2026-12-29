// Unpublished auth candidate must never share the development identifier or masquerade as a store release.
module.exports=({config})=>{
  const stage=process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH==="1";
  const prod=process.env.EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH==="1";
  const profile=process.env.SPEAKOUT_BUILD_PROFILE||"development";
  const store=process.env.EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE==="1";
  if(stage&&prod)throw new Error("Staging and production authentication may not coexist.");
  if(profile==="store-release"){
    if(!prod||stage||!store)throw new Error("Store release requires mutually exclusive production authentication and explicit store mode.");
    const platform=process.env.SPEAKOUT_RELEASE_PLATFORM;
    const version=process.env.SPEAKOUT_RELEASE_VERSION;
    if(platform!=="android"&&platform!=="ios")throw new Error("Select the approved Android or iOS store release platform.");
    if(!/^\d+\.\d+\.\d+$/.test(version||""))throw new Error("Supply a valid approved store version.");
    const {android:androidDefaults,ios:iosDefaults,...common}=config;
    const release={...common,name:"SpeakOut Community",slug:"speakout-community",scheme:"speakout-community",version,platforms:[platform]};
    if(platform==="android"){
      const build=process.env.SPEAKOUT_ANDROID_VERSION_CODE;
      if(!/^[1-9]\d{0,9}$/.test(build||"")||Number(build)>2100000000)throw new Error("Supply a valid approved Android version code.");
      return {...release,android:{...androidDefaults,package:"org.speakoutmentalhealth.community",versionCode:Number(build),allowBackup:false}};
    }
    const build=process.env.SPEAKOUT_IOS_BUILD_NUMBER;
    if(!/^[1-9]\d{0,8}$/.test(build||""))throw new Error("Supply a valid approved iOS build number.");
    return {...release,ios:{...iosDefaults,bundleIdentifier:"org.speakoutmentalhealth.community",buildNumber:build}};
  }
  if(store)throw new Error("Store mode is unavailable in development or candidate profiles.");
  if(profile==="development"&&!prod)return config;
  if(profile!=="production-candidate"||!prod||stage)throw new Error("Production auth requires the explicit unpublished production-candidate profile.");
  return {...config,name:"SpeakOut Community (Release Candidate)",slug:"speakout-community-candidate",scheme:"speakout-community-candidate",
    ios:{...config.ios,bundleIdentifier:"org.speakoutmentalhealth.community.candidate"},
    android:{...config.android,package:"org.speakoutmentalhealth.community.candidate",allowBackup:false}};
};

