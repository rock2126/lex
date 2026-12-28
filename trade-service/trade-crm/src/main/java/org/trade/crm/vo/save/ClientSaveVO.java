
package org.trade.crm.vo.save;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;
import org.trade.crm.enums.UsableStatus;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Null;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.AssertTrue;
import java.io.Serializable;
import java.util.Date;
import com.fasterxml.jackson.annotation.JsonIgnore;
import org.trade.crm.vo.ClientProfile;
import jakarta.validation.Valid;

/**
 * 经理用户 视图实体类
 *
 * @author trade
 * @since 2024-05-19
 */
@Data
public class ClientSaveVO implements Serializable {
	private static final long serialVersionUID = 1L;

	@Valid
	private ClientProfile profile;

	@JsonIgnore
	private String registrationSource = "Other";

	// ------------------------------- 用户信息 -------------------------------

	/**
	 * 主健ID
	 */
	@JsonSerialize(using = ToStringSerializer.class)
	@Schema(description = "主健ID")
	@Null
	private Long id;
	/**
	 * 账号
	 */
//	@NotBlank(message = "{param.not_null}")
//	@Schema(description = "账号", requiredMode = Schema.RequiredMode.REQUIRED)
//	private String account;
	/**
	 * 密码
	 */
	@NotBlank(message = "{param.not_null}")
	@Schema(description = "密码")
	private String password;
	/**
	 * 昵称
	 */
	@Schema(description = "昵称")
	@Pattern(regexp = "[^\\p{C}]{1,20}")
	private String name;

	@Pattern(regexp = "[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,2}")
	private String language;
	/**
	 * 真名
	 */
	@Schema(description = "真名")
	@Pattern(regexp = "[^\\p{C}]{1,64}")
	@NotBlank
	private String realName;
	/**
	 * 头像
	 */
	@Schema(description = "头像")
	private String avatar;
	/**
	 * 邮箱
	 */
	@Schema(description = "邮箱")
	@Email
	@NotBlank
	@Size(min = 6, max = 45)
	@Pattern(regexp = "[^*]+")
	private String email;
	/**
	 * 手机号码区域代码
	 */
	@Schema(description = "手机号码区域代码")
	private String phoneAreaCode;
	/**
	 * 手机
	 */
	@Schema(description = "手机")
	@Pattern(regexp = "[0-9]{8,15}")
	private String phone;

	@AssertTrue
	public boolean isValidPhoneArea() {
		return phone == null || (phoneAreaCode != null && phoneAreaCode.matches("[+][0-9]{1,4}"));
	}
	/**
	 * 生日
	 */
	@Schema(description = "生日")
	@PastOrPresent
	private Date birthday;
	/**
	 * 性别
	 */
	@Schema(description = "性别")
	@Min(1)
	@Max(2)
	private Integer sex;
	/**
	 * 状态
	 */
	@Schema(description = "状态")
	private UsableStatus status;

	// ------------------------------- 客户信息 -------------------------------

	/**
	 * 客户组ID
	 */
	@JsonSerialize(using = ToStringSerializer.class)
	@Schema(description = "客户组ID")
	@NotNull
	private Long clientGroupId;
	/**
	 * 国家
	 */
	@Schema(description = "国家")
	@Size(max = 64)
	private String country;
	/**
	 * 地址
	 */
	@Schema(description = "地址")
	@Size(max = 256)
	private String address;
	/**
	 * 备注
	 */
	@Schema(description = "备注")
	@Size(max = 255)
	private String remark;


	@JsonSerialize(using = ToStringSerializer.class)
	@Schema(description = "账户组ID")
	private Long accountGroupId;


	@Schema(description = "用户类型")
	private Integer userType;

	@Schema(description = "渠道名称")
	private String channelName;

	@Schema(description = "渠道Id")
	private Long channelId;




}
