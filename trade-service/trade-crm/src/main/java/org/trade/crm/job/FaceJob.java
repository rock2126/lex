package org.trade.crm.job;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.trade.crm.service.IKycAuthService;

import jakarta.annotation.Resource;

@Component
@ConditionalOnProperty(name = "tencent.kyc.open", havingValue = "true")
@Slf4j
public class FaceJob {

	@Resource
	private IKycAuthService kycAuthService;

	@Scheduled(cron = "0/5 * * * * ? ")
	public void faceResultJob() {
		kycAuthService.updateFaceResult();
	}



}
