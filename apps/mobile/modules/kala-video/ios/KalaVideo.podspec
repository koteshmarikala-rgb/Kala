Pod::Spec.new do |s|
  s.name           = 'KalaVideo'
  s.version        = '0.1.0'
  s.summary        = 'Makes videos smaller on the phone'
  s.description    = 'Makes videos smaller on the phone, before they are shared on KALA'
  s.license        = 'Proprietary'
  s.author         = 'KALA'
  s.homepage       = 'https://kala-dusky.vercel.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
